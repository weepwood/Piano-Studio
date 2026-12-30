import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.addInitScript(() => {
    window.starts = []
    window.level = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 2) window.starts.push([args[0], this.context.currentTime])
      return start.apply(this, args)
    }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (...args) {
      if (args[0] instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser()
        connect.call(this, meter)
        const pcm = new Float32Array(meter.fftSize)
        setInterval(() => {
          meter.getFloatTimeDomainData(pcm)
          window.level = Math.max(window.level, ...pcm)
        }, 40)
      }
      return connect.apply(this, args)
    }
  })
  await page.goto(pathToFileURL(resolve('release/弦间钢琴.html')).href)
  await page.locator('.pianoLabel i.on').waitFor()
  await page.getByRole('combobox', { name: '演奏速度' }).click()
  await page.getByRole('option', { exact: true, name: '2×' }).click()
  await page.click('.play')
  await page.waitForSelector('.play[aria-label="暂停"]')
  await page.waitForSelector('.play[aria-label="自动演奏"]', { timeout: 85000 })
  const { starts, level } = await page.evaluate(() => ({ starts: window.starts, level: window.level }))
  console.log(
    'BWV 846, 2× — scheduled nodes',
    starts.length,
    'peak signal',
    level,
    'onset scheduling lead (min ms)',
    1000 * Math.min(...starts.map(([t, now]) => t - now)),
  )
  assert.equal(starts.length, 549)
  assert(level > 0.001)
} finally {
  await browser.close()
}
