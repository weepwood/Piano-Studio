import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

// Exercise the same source, decoder, gain envelopes, filters and final limiter
// as the keyboard. Isolate the first 300 ms of each note from its neighbours.
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
try {
  const url = server.resolvedUrls.local[0] + 'measure'
  let previous
  let peak = 0,
    minRise = Infinity,
    largestJump = 0
  for (let velocity = 4; velocity < 128; velocity += 8) {
    const page = await browser.newPage()
    await page.route(url, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Piano</title>' }),
    )
    await page.goto(url)
    const levels = await page.evaluate(async (velocity) => {
      const { Piano } = await import('/src/audio/piano.ts')
      const rate = 48000,
        spacing = 0.46
      const render = new OfflineAudioContext(2, Math.ceil(88 * spacing * rate), rate)
      render.resume = async () => {}
      window.AudioContext = class {
        constructor() {
          return render
        }
      }
      const piano = new Piano()
      piano.quality = 16
      piano.room = 0
      piano.resonance = 0
      await piano.enable()
      const keys = Array.from({ length: 88 }, (_, index) => ({ pitch: 21 + index, velocity }))
      await piano.prepare(keys, false)
      keys.forEach(({ pitch }, i) => piano.schedule(pitch, velocity, 0.012 + i * spacing, 0.31, 0, true))
      if (piano.voices !== keys.length) throw Error('missing or unexpected voice')
      const output = await render.startRendering()
      const left = output.getChannelData(0),
        right = output.getChannelData(1)
      return keys.map(({ pitch }, i) => {
        const first = Math.round((0.018 + i * spacing) * rate)
        const n = Math.round(0.3 * rate)
        let energy = 0,
          peak = 0,
          mono = 0
        for (let j = first; j < first + n; j++) {
          const a = left[j],
            b = right[j]
          energy += (a * a + b * b) / 2
          mono += ((a + b) / 2) ** 2
          peak = Math.max(peak, Math.abs(a), Math.abs(b))
        }
        return { pitch, peak, db: 10 * Math.log10(energy / n), monoLoss: 10 * Math.log10(mono / energy) }
      })
    }, velocity)
    await page.close()
    for (const [i, note] of levels.entries()) {
      const name = 'pitch ' + note.pitch + ', velocity ' + velocity
      assert(note.peak > 0 && note.peak < 1 && Number.isFinite(note.db), name)
      peak = Math.max(peak, note.peak)
      if (previous) {
        const rise = note.db - previous[i].db
        assert(rise > 0, name + ': ' + rise + ' dB')
        minRise = Math.min(minRise, rise)
      }
      if (note.pitch === 72) {
        const delta = note.db - (levels[i - 3].db + levels[i + 3].db) / 2
        assert(Math.abs(delta) < 1 && note.monoLoss > -6, name)
        largestJump = Math.max(largestJump, Math.abs(delta))
      }
    }
    previous = levels
  }
  console.log({ notes: 88 * 16, peak, minRise, largestC5Deviation: largestJump })
} finally {
  await browser.close()
  await server.close()
}
