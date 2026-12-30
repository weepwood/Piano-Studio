import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.addInitScript(() => {
    window.peaks = []
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (...args) {
      if (args[0] instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser()
        const pcm = new Float32Array(meter.fftSize)
        connect.call(this, meter)
        setInterval(() => {
          meter.getFloatTimeDomainData(pcm)
          window.peaks.push(Math.max(...pcm, -Math.min(...pcm)))
        }, 17)
      }
      return connect.apply(this, args)
    }
  })
  await page.goto(pathToFileURL(resolve('release/弦间钢琴.html')).href)
  await page.waitForSelector('.pianoLabel i.on')
  const result = await page.evaluate(async () => {
    const names = Object.keys(window.__PIANO_FILES__).filter(
      (x) => x.startsWith('keys/') || x.startsWith('attacks/'),
    )
    const ctx = new OfflineAudioContext(2, 1, 44100)
    let shortest = Infinity,
      longestFX = 0
    for (let j = 0; j < names.length; j += 4) {
      await Promise.all(
        names.slice(j, j + 4).map(async (name) => {
          const bin = atob(window.__PIANO_FILES__[name])
          const array = new Uint8Array(bin.length)
          for (let k = 0; k < bin.length; k++) array[k] = bin.charCodeAt(k)
          const decoded = await ctx.decodeAudioData(array.buffer)
          if (decoded.numberOfChannels !== 2) throw Error(name + ' expected stereo')
          if (![0, 1].every((ch) => decoded.getChannelData(ch).some((n) => Math.abs(n) > 0.00001)))
            throw Error(name + ' silent channel')
          if (name.startsWith('attacks/')) {
            if (decoded.duration < 2.5 || decoded.duration > 2.7) throw Error(name)
          } else if (name.startsWith('keys/v')) shortest = Math.min(shortest, decoded.duration)
          else longestFX = Math.max(longestFX, decoded.duration)
        }),
      )
    }
    return {
      stereo: names.length,
      attacks: names.filter((x) => x.startsWith('attacks/')).length,
      shortest,
      longestFX,
    }
  })
  console.log(result)
  assert.equal(result.stereo, 625)
  assert.equal(result.attacks, 30)
  assert(result.shortest > 2 && result.longestFX < 2)
  await page.click('.pianoLabel')
  const peaks = []
  for (const strength of [25, 65, 106]) {
    await page.locator('.setting input').first().fill(String(strength))
    await page.evaluate(() => (window.peaks = []))
    await page.click('.audition button')
    await page.waitForTimeout(940)
    peaks.push(await page.evaluate(() => Math.max(...window.peaks)))
  }
  console.log('C4 attack peaks at 25, 65, 106:', peaks)
  assert(peaks[0] > 0.001 && peaks[1] > peaks[0] && peaks[2] > peaks[1] && peaks[2] < 1)
} finally {
  await browser.close()
}
