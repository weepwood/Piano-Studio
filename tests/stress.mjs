import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 } })
  await page.addInitScript(() => {
    window.stats = []
    window.gaps = []
    window.decodes = 0
    window.elapsed = 0
    window.longs = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration > 2) {
        window.stats.push([args[0], this.context.currentTime, this.buffer.duration])
        window.ac = this.context
      }
      return start.apply(this, args)
    }
    const decode = BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData = function (...args) {
      window.decodes++
      return decode.apply(this, args)
    }
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (window.active) window.longs.push(e.duration)
    }).observe({ type: 'longtask' })
    let past = 0
    requestAnimationFrame(function watch(t) {
      if (window.active && past) window.gaps.push(t - past)
      past = t
      requestAnimationFrame(watch)
    })
  })
  const url = pathToFileURL(resolve(process.argv[2] || 'release/弦间钢琴.html')).href
  await page.goto(url)
  await page.locator('.pianoLabel .on').waitFor()
  await page.click('.shelfButton')
  await page.getByRole('searchbox').fill(process.argv[3] || '幻想即兴曲')
  await page.locator('.pick').first().click()
  await page.waitForSelector('h1:has-text("' + (process.argv[3] || '幻想即兴曲') + '")')
  await page.getByRole('combobox', { name: '演奏速度' }).click()
  await page.getByRole('option', { exact: true, name: '2×' }).click()
  const now = Date.now()
  await page.click('.play')
  await page.waitForFunction(() => window.stats.length > 0)
  const latency = Date.now() - now
  await page.evaluate((stress) => {
    window.active = true
    if (stress)
      setInterval(() => {
        const t = performance.now()
        while (performance.now() - t < 170) {}
      }, 1400)
  }, !!process.env.STRESS)
  await page.waitForFunction(() => window.ac.currentTime - window.stats[0][0] > 16.5, null, {
    timeout: 50000,
  })
  const m = await page.evaluate(() => {
    window.active = false
    const x = window.stats.filter(([at]) => at - window.stats[0][0] < 16 - 0.001)
    const leads = x.map(([a, b]) => Math.round(1000 * (a - b)))
    const gaps = window.gaps.sort((a, b) => a - b)
    return {
      notes: x.length,
      late: leads.filter((i) => i <= 0).length,
      short: leads.filter((i) => i < 15).length,
      minLead: Math.min(...leads),
      decoded: window.decodes,
      frame95: gaps[Math.floor(gaps.length * 0.95)],
      frame99: gaps[Math.floor(gaps.length * 0.99)],
      maxFrame: Math.max(...gaps),
      longTasks: window.longs.length,
    }
  })
  console.log({ latency, ...m })
  if (!process.argv[3]) assert.equal(m.notes, 538)
  assert.equal(m.late, 0)
} finally {
  await browser.close()
}
