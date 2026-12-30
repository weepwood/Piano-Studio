import { chromium } from 'playwright'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { relative, extname } from 'node:path'
import assert from 'node:assert/strict'
import { midi } from '../src/music/midi.ts'
import { stretch } from '../src/audio/acoustics.ts'

const meta = JSON.parse(readFileSync('src/audio/samples.json', 'utf8'))
const lookup = {}
for (const dir of ['keys', 'attacks'])
  for (const file of readdirSync('public/' + dir)) {
    if (!file.endsWith('.mp3')) continue
    const bytes = readFileSync('public/' + dir + '/' + file)
    const fingerprint = bytes.length + ':' + bytes.subarray(1500, 1564).toString('base64')
    assert.ok(!lookup[fingerprint], file)
    lookup[fingerprint] = (dir === 'attacks' ? 'short-' : '') + file.slice(0, -4)
  }
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.mp3': 'audio/mpeg',
  '.pdf': 'application/pdf',
  '.mid': 'audio/midi',
  '.wasm': 'application/wasm',
}
const editions = JSON.parse(await readFile('src/library/editions.json', 'utf8'))
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const f = resolve('dist', '.' + (pathname === '/' ? '/index.html' : pathname))
    if (relative(resolve('dist'), f).startsWith('..')) throw Error()
    const data = await readFile(f)
    res.writeHead(200, { 'Content-Type': mime[extname(f)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const address = 'http://127.0.0.1:' + server.address().port + '/'

const originals = process.argv.includes('--originals')
const recent = JSON.parse(readFileSync(originals ? 'src/library/originals.json' : 'src/library/recent.json'))
const stats = new Map(JSON.parse(readFileSync('src/library/stats.json')).map((s) => [s.id, s]))
const ids = process.argv.slice(2).filter((s) => s !== '--originals')
const queue = editions
  .filter((e) => Object.hasOwn(recent, e.id) && (!ids.length || ids.includes(e.id)))
  .sort((a, b) => stats.get(b.id).duration - stats.get(a.id).duration)
assert.equal(queue.length, ids.length || Object.keys(recent).length)
const failures = []
const browser = await chromium.launch()
async function worker() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 780 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.addInitScript((lookup) => {
      window.nodes = []
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (dest, ...args) {
        if (dest instanceof AudioDestinationNode && !window.meter) {
          const meter = this.context.createAnalyser()
          window.meter = meter
          meter.fftSize = 4096
          connect.call(this, meter)
          const a = new Float32Array(meter.fftSize)
          setInterval(() => {
            if (!window.monitoring) return
            meter.getFloatTimeDomainData(a)
            let peak = 0
            for (const y of a) peak = Math.max(peak, Math.abs(y))
            window.peak = Math.max(window.peak, peak)
            window.frames++
            if (peak > 0.001) window.audible++
          }, 50)
        }
        return connect.call(this, dest, ...args)
      }
      const names = new WeakMap()
      const decode = BaseAudioContext.prototype.decodeAudioData
      BaseAudioContext.prototype.decodeAudioData = async function (data, ...args) {
        const fingerprint =
          data.byteLength + ':' + btoa(String.fromCharCode(...new Uint8Array(data.slice(1500, 1564))))
        const b = await decode.call(this, data, ...args)
        names.set(b, lookup[fingerprint])
        return b
      }
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 2)
          window.nodes.push([
            args[0],
            this.context.currentTime,
            names.get(this.buffer),
            this.playbackRate.value,
          ])
        return start.apply(this, args)
      }
    }, lookup)

    await page.goto(address)
    await page.waitForSelector('.pianoLabel i.on')
    while (queue.length) {
      const e = queue.shift()
      const id = e.id
      try {
        const song = midi(readFileSync('public/scores/' + id + '.mid'), e.title, {
          hands: e.hands.split('').map((h) => (h === 'r' ? 'right' : 'left')),
          pickup: e.pickup,
        })
        await page.click('.shelfButton')
        await page.getByRole('searchbox').fill(e.title)
        await page.locator('.pick').first().click()
        await page.getByRole('heading', { name: e.title, exact: true }).first().waitFor({ timeout: 8000 })
        await page.getByRole('combobox', { name: '演奏速度' }).click()
        await page.getByRole('option', { exact: true, name: '2×' }).click()
        await page.evaluate(() => {
          window.nodes = []
          window.monitoring = true
          window.peak = window.frames = window.audible = 0
        })
        await page.click('.play')
        await page.waitForSelector('.play[aria-label="暂停"]', { timeout: 8000 })
        console.log('started', id, song.notes.length)
        await page.waitForSelector('.play[aria-label="自动演奏"]', { timeout: song.duration * 700 + 18000 })
        const { nodes, peak, frames, audible } = await page.evaluate(() => {
          window.monitoring = false
          return { nodes: window.nodes, peak: window.peak, frames: window.frames, audible: window.audible }
        })
        let minLead = Infinity,
          maxError = 0,
          short = 0,
          pitchErrors = 0
        assert.equal(nodes.length, song.notes.length, id + ' note count')
        for (const [i, [at, now, sample, ratio]] of nodes.entries()) {
          const n = song.notes[i]
          if (sample.startsWith('short-')) short++
          const key = sample.replace('short-', 'v8-')
          const root = Number(key.split('-')[1])
          const cents = 100 * (root - n.pitch) + meta[key].cents + 1200 * Math.log2(ratio) - stretch(n.pitch)
          if (Math.abs(cents) > 0.01) pitchErrors++
          minLead = Math.min(minLead, 1000 * (at - now))
          maxError = Math.max(maxError, 1000 * Math.abs(at - nodes[0][0] - (n.at - song.notes[0].at) / 2))
        }
        assert.deepEqual(errors, [])
        assert.ok(peak > 0.001 && peak < 1 && audible > 10, id + ' meter ' + [peak, audible, frames])
        assert.equal(pitchErrors, 0)
        assert.ok(maxError < 0.1)
        assert.ok(minLead > 0)

        console.log(
          JSON.stringify({
            id,
            notes: nodes.length,
            minLead,
            maxError,
            pitchErrors,
            short,
            peak,
            audible,
            frames,
          }),
        )
      } catch (err) {
        console.error('failure', id, err)
        failures.push(id)
        errors.length = 0
        await page.reload()
        await page.waitForSelector('.pianoLabel i.on')
      }
    }
  } finally {
    await page.close()
  }
}
try {
  await Promise.all(Array.from({ length: Math.min(5, queue.length) }, () => worker()))
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
  server.close()
}
