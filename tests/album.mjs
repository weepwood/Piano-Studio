import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const entries = JSON.parse(readFileSync('src/library/editions.json')).filter((e) =>
  e.opus.startsWith('晴雨之间 '),
)
assert.equal(entries.length, 8)
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1380, height: 880 } })
    page.setDefaultTimeout(14000)
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    const shot = async (file) => {
      if (process.env.SHOTS && engine === chromium)
        await page.screenshot({ path: resolve(process.env.SHOTS, file + '.png') })
    }
    await page.goto(pathToFileURL(resolve('release/弦间钢琴.html')).href)
    await page.waitForSelector('.pianoLabel i.on')
    for (const [i, e] of entries.entries()) {
      await click('曲谱库')
      await click('晴雨之间 8')
      assert.equal(await page.locator('.quickPlay').count(), entries.length)
      if (!i) await shot('newalbum')
      await page.locator('.quickPlay').nth(i).click()
      await page.getByRole('heading', { name: e.title, exact: true }).first().waitFor()
      await page.waitForSelector('.play[aria-label="暂停"]')
      await page.waitForSelector('.keys .down')
      if (!i) {
        await click('听副歌')
        await page.waitForSelector('.keys .down')
        await shot('newpiece')
        for (const width of [390, 320, 360, 375, 410, 491, 571, 768]) {
          await page.setViewportSize({ width, height: 780 })
          await shot('playing' + width)
          assert(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth <= innerWidth &&
                [...document.querySelectorAll('.parts button')].every(
                  (x) => x.getBoundingClientRect().right <= innerWidth + 1,
                ),
            ),
          )
        }
        await page.setViewportSize({ width: 1380, height: 880 })
      }
      await click('暂停')
      console.log(engine.name(), 'direct', e.title)
    }
    await click('曲谱库')
    await click('晴雨之间 8')
    await page.locator('.pick').first().click()
    await click('专辑连播')
    const progress = page.locator('.progress input')
    for (const [i, e] of entries.entries()) {
      await page.getByRole('heading', { name: e.title, exact: true }).first().waitFor()
      if (i) {
        await page.waitForSelector('.play[aria-label="暂停"]')
        await page.waitForSelector('.keys .down')
        await click('暂停')
      }
      const max = await progress.getAttribute('max')
      await progress.fill(String(Number(max) - 0.66))
      await click('自动演奏')
      await page.waitForSelector('.play[aria-label="暂停"]')
      if (i === entries.length - 1) {
        await page.waitForSelector('.play[aria-label="自动演奏"]')
        await page.locator('.chain[aria-pressed="false"]').first().waitFor()
        assert.equal(await page.locator('h1').innerText(), e.title)
      }
      console.log(engine.name(), 'chain', i + 1)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
