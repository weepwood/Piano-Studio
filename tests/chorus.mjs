import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const songs = JSON.parse(readFileSync('src/library/originals.json'))
const stats = JSON.parse(readFileSync('src/library/stats.json'))
const titles = JSON.parse(readFileSync('src/library/editions.json')).filter((e) => e.id in songs)
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      offline: true,
      viewport: { width: 1360, height: 820 },
    })
    page.setDefaultTimeout(15000)
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(pathToFileURL(resolve('release/弦间钢琴.html')).href)
    await page.waitForSelector('.pianoLabel i.on')
    for (const [i, e] of titles.entries()) {
      await click('曲谱库')
      await click('原创 ' + titles.length)
      assert.equal(await page.locator('.pick').count(), titles.length)
      if (i === 0 && engine === chromium && process.env.SHOTS)
        await page.screenshot({
          path: resolve(process.env.SHOTS, 'library.png'),
        })
      await page.locator('.pick').nth(i).click()
      await page.getByRole('heading', { name: e.title, exact: true }).waitFor()
      const story = e.id === 'sixth-raindrop'
      const targets = story ? songs[e.id] : songs[e.id].filter((s) => s.name.startsWith('副歌'))
      for (const [j, section] of targets.entries()) {
        if (story) await page.getByLabel('跳转故事段落').selectOption(String(section.bar))
        else await click(j ? '听第二遍' : '听副歌')
        await page.waitForSelector('.play[aria-label="暂停"]')
        await page.waitForSelector('.keys .down')
        const time = Number(await page.locator('.progress input').inputValue())
        assert(time >= section.time - 0.2 && time < section.time + 2, e.id + ' ' + time)
        await click('暂停')
        await click('原谱')
        await page.waitForSelector('.pages canvas')
        await page
          .getByText(
            Math.ceil(section.bar / 16) + ' / ' + Math.ceil(stats.find((s) => s.id === e.id).measures / 16),
            { exact: true },
          )
          .waitFor()
        await click('关闭')
      }
      await page.setViewportSize({ width: 360, height: 770 })
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.setViewportSize({ width: 1360, height: 820 })
      console.log(engine.name(), e.title, 'sections and score pages OK')
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
