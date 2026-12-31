import { chromium, webkit } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL(resolve('release/弦间钢琴.html')).href
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(6500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const pick = (name) => page.getByRole('combobox', { name, exact: true })
  const option = (name) => page.getByRole('option', { name, exact: true })
  const escape = () => page.keyboard.press('Escape')
  const list = page.getByRole('listbox')
  const closeMenu = async () => {
    await list.waitFor()
    await escape()
    await list.waitFor({ state: 'hidden' })
  }
  async function fit(width, height) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(110)
    const metrics = await page.evaluate(() => {
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect()
      const a = rect('.rain'),
        b = rect('.keys')
      const overflow = [
        ...document.querySelectorAll('button,.progress,.pitchRange,.deck,.transport,.markers,.keys,.rain'),
      ].find((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1)
      })
      return {
        spill: overflow?.outerHTML.slice(0, 120),
        width: document.documentElement.scrollWidth,
        diff: Math.max(Math.abs(a.left - b.left), Math.abs(a.right - b.right), Math.abs(a.bottom - b.top)),
        height: a.height,
      }
    })
    assert.ok(
      !metrics.spill && metrics.width <= width && metrics.diff <= 1 && metrics.height > 80,
      width + ' ' + JSON.stringify(metrics),
    )
  }
  try {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'requestMIDIAccess', {
        value: async () => ({
          inputs: new Map([['in', { id: 'in', name: '测试输入' }]]),
          outputs: new Map([['out', { id: 'out', name: '测试输出', send() {} }]]),
        }),
      })
      window.traces = []
      const rect = CanvasRenderingContext2D.prototype.roundRect
      CanvasRenderingContext2D.prototype.roundRect = function (...args) {
        if (this.canvas.classList.contains('rain')) {
          const [left, , width] = args
          const { x } = this.canvas.getBoundingClientRect()
          window.traces.push(x + left + width / 2)
        }
        return rect.apply(this, args)
      }
    })
    await page.goto(url)
    await page.waitForSelector('.rain')
    assert.equal(await page.locator('select').count(), 0)
    const lens = page.locator('aside[aria-label="和声透镜"]')
    assert.equal(await lens.count(), 0)
    await click('和声')
    assert.match(await lens.textContent(), /第 1 小节.*C 大调.*主功能/)
    await fit(1280, 720)
    assert.ok(
      await lens.evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <=
          document.querySelector('.rain').getBoundingClientRect().top + 1,
      ),
    )
    await click('练习谱')
    await click('下一小节')
    assert.equal(await lens.locator('strong').textContent(), 'Dm7/C')
    await click('瀑布流')
    await click('自动演奏')
    await lens.locator('strong').filter({ hasText: 'G7/B' }).waitFor({ timeout: 12000 })
    await click('暂停')
    assert.equal(await lens.locator('strong').textContent(), 'G7/B')
    await click('和声')
    assert.equal(await lens.count(), 0)
    await click('回到开头')
    await fit(1440, 900)
    await click('曲谱库')
    await pick('按风格筛选').click()
    await closeMenu()
    assert.equal(await page.locator('dialog[open]').count(), 1)
    await pick('按难度筛选').click()
    await option('挑战').click()
    assert.equal(await page.locator('.libraryList .pick small.level').first().textContent(), '挑战')
    await click('清除筛选')
    await page.getByRole('searchbox').fill('慢半拍的喜欢')
    await page.locator('.pick').first().click()
    await page.waitForSelector('h1:has-text("慢半拍的喜欢")')
    await pick('演奏速度').focus()
    await page.keyboard.press('Enter')
    await page.locator('.choiceRow:focus').waitFor()
    await page.keyboard.press('End')
    await page.locator('.choiceRow:focus').filter({ hasText: '倍速' }).waitFor()
    await page.keyboard.press('Enter')
    await list.waitFor({ state: 'hidden' })
    assert.equal((await pick('演奏速度').textContent()).trim(), '2×')
    await click('听副歌')
    await page.waitForSelector('.keys .down')
    await click('沉浸模式')
    await pick('瀑布流效果').click()
    await closeMenu()
    await page.waitForSelector('.immersed')
    await pick('瀑布流效果').click()
    await option('暮色').click()
    await page.waitForSelector('[data-scene=dusk]')
    await fit(844, 390)
    await fit(1440, 900)
    await escape()
    await page.waitForSelector('.immersed', { state: 'hidden' })
    await click('暂停')
    await page.waitForSelector('.keys .down', { state: 'hidden' })
    await click('回到开头')
    await page.locator('.rain').click({ position: { x: 35, y: 15 } })
    const time = await page.locator('.progress input').evaluate((e) => +e.value)
    assert.ok(time > 3.6 && time < 4.5)
    for (const w of [320, 360, 375, 390, 430, 520, 600, 640, 768, 820, 900, 1001, 1024, 1190, 1440])
      await fit(w, 810)
    await page.evaluate(() => (window.traces = []))
    await click('自动演奏')
    await page.waitForSelector('.keys .down')
    await page.waitForFunction(() => window.traces.length >= 100)
    const error = await page.evaluate(() => {
      const centers = [...document.querySelectorAll('.keys button')].map((el) => {
        const r = el.getBoundingClientRect()
        return r.x + r.width / 2
      })
      return Math.max(...window.traces.map((x) => Math.min(...centers.map((c) => Math.abs(c - x)))))
    })
    console.log(engine.name(), 'largest note to key center deviation in CSS px', error)
    assert.ok(error < 1.1)
    await click('暂停')
    await fit(375, 812)
    await pick('瀑布流效果').tap()
    await option('纯净').tap()
    await page.waitForSelector('[data-scene=clear]')
    await click('放大')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await click('自动演奏')
    await page.waitForSelector('.keys .down')
    await click('练习谱')
    await page.waitForSelector('.staff')
    await click('瀑布流')
    await page.waitForSelector('.keys .down')
    await click('暂停')
    await click('曲谱库')
    await page.locator('.pick').first().click()
    await page.waitForSelector('h1:has-text("C 大调前奏曲")')
    await page.waitForSelector('.rain')
    await click('演奏设置')
    await click('连接 MIDI 设备')
    await pick('MIDI 输入').click()
    await option('测试输入').click()
    await pick('MIDI 输出').click()
    await option('测试输出').click()
    assert.equal((await pick('MIDI 输入').textContent()).trim(), '测试输入')
    assert.equal((await pick('MIDI 输出').textContent()).trim(), '测试输出')
    await pick('MIDI 输出').click()
    await option('网页钢琴').click()
    await click('关闭')
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'stage, responsive sizes, touch, keyboard, menus, switching scores OK')
  } catch (e) {
    console.log(
      engine.name(),
      errors,
      await page
        .locator('body')
        .innerText()
        .then((s) => s.slice(0, 260)),
    )
    throw e
  } finally {
    await browser.close()
  }
}
