import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const url = pathToFileURL(resolve('release/弦间钢琴.html')).href
for (const engine of [chromium, webkit]) {
  const b = await engine.launch()
  try {
    const page = await b.newPage({
      viewport: { width: 1440, height: 900 },
      offline: true,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(10500)
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    const shot = async (name) => {
      if (process.env.SHOTS && engine === chromium)
        await page.screenshot({ path: join(process.env.SHOTS, name + '.png') })
    }
    await page.goto(url)
    await page.waitForSelector('.pianoLabel i.on')
    await click('曲谱库')
    for (const [filter, n] of [
      ['华语传唱', 30],
      ['流行旋律', 60],
      ['原创 12', 12],
      ['晴雨之间 8', 8],
      ['动漫关联', 16],
      ['网络配乐', 24],
      ['上期 36', 36],
    ]) {
      await click(filter)
      assert.equal(await page.locator('.quickPlay').count(), n, filter)
    }
    await shot('newlib')
    const titles = new Set()
    for (let i = 0; i < 36; i++) {
      if (i) {
        await click('曲谱库')
        await click('上期 36')
      }
      const btn = page.locator('.quickPlay').nth(i)
      const title = (await btn.getAttribute('aria-label')).slice(3)
      await btn.click()
      await page.waitForSelector('.keys .down')
      await page.waitForSelector('.play[aria-label="暂停"]')
      assert.equal(await page.locator('h1').textContent(), title)
      titles.add(title)
      if (i === 1 && process.env.SHOTS) {
        await page.waitForTimeout(1850)
        await shot('scene')
      }
      await click('暂停')
    }
    assert.equal(titles.size, 36)
    assert.deepEqual(errors, [])
    console.log(engine.name(), '36/36 direct plays passed')
    await page.close()
    const blocked = await b.newPage({ offline: true })
    blocked.setDefaultTimeout(10500)
    await blocked.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', {
        get() {
          throw new DOMException('Blocked', 'SecurityError')
        },
      })
    })
    await blocked.goto(url)
    await blocked.waitForSelector('.pianoLabel i.on')
    await blocked.locator('input[type=file]').setInputFiles({
      name: '临时.mid',
      mimeType: 'audio/midi',
      buffer: await readFile('public/scores/931.mid'),
    })
    await blocked.getByRole('button', { name: '应用音轨' }).click()
    await blocked.click('.shelfButton')
    await blocked.getByRole('button', { name: '本地 1' }).click()
    await blocked
      .getByText(/仅本次/)
      .first()
      .waitFor()
    await blocked.locator('.quickPlay').first().click()
    await blocked.waitForSelector('.keys .down')
    console.log(engine.name(), 'temporary playback with blocked storage passed')
  } finally {
    await b.close()
  }
}
