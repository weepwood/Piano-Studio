import { chromium } from 'playwright'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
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
const browser = await chromium.launch()
async function verify(id, part) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 } })
  try {
    const song = midi(readFileSync('public/scores/' + id + '.mid'), id, { hands: ['left', 'right'] })
    await page.addInitScript((lookup) => {
      window.nodes = []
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
    await page.goto(pathToFileURL(resolve('release/弦间钢琴.html')).href)
    await page.waitForSelector('.pianoLabel .on')
    await page.click('.shelfButton')
    await page.getByRole('searchbox').fill('贝多芬 月光')
    await page.locator('.pick').nth(part).click()
    await page.waitForSelector('h1:has-text("第' + '一二三'[part] + '乐章")')
    await page.getByRole('combobox', { name: '演奏速度' }).click()
    await page.getByRole('option', { exact: true, name: '2×' }).click()
    await page.click('.play')
    await page.waitForSelector('.play[aria-label="暂停"]')
    console.log('started', id, song.notes.length)
    await page.waitForSelector('.play[aria-label="自动演奏"]', { timeout: song.duration * 650 + 15000 })
    const nodes = await page.evaluate(() => window.nodes)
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
    console.log({ id, notes: nodes.length, minLead, maxError, pitchErrors, short })
    assert.equal(pitchErrors, 0)
    assert.ok(maxError < 0.1)
    assert.ok(minLead > 0)
  } finally {
    await page.close()
  }
}
try {
  const results = await Promise.allSettled(['moon', 'b14-2', 'b14-3'].map(verify))
  for (const r of results) if (r.status === 'rejected') throw r.reason
} finally {
  await browser.close()
}
