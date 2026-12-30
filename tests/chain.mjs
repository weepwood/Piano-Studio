import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1320, height: 850 } })
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    page.setDefaultTimeout(15000)
    await page.goto(pathToFileURL(resolve('release/弦间钢琴.html')).href)
    await page.waitForSelector('.pianoLabel .on')
    await click('曲谱库')
    await click('贝多芬奏鸣曲')
    await page.getByRole('combobox', { name: '选择奏鸣曲' }).click()
    await page.getByRole('option', { name: /^第 14 号/ }).click()
    await page.locator('.pick').first().click()
    await page.waitForSelector('h1:has-text("第一乐章")')
    await click('乐章连播')
    await click('原谱')
    await page.waitForSelector('.pages canvas')
    for (const [name, end] of [
      ['第二乐章', '1 / 1'],
      ['第三乐章', '1 / 10'],
    ]) {
      const progress = page.locator('.readPlayer input')
      const max = await progress.evaluate((el) => +el.max)
      await progress.fill(String(max - 0.75))
      await click('播放原谱演奏')
      await page.waitForSelector('dialog #dialogtitle:has-text("' + name + '")')
      await page.getByText(end, { exact: true }).waitFor()
      await page.waitForFunction(() => Number(document.querySelector('.readPlayer input')?.value) > 0.25)
      await click('暂停原谱演奏')
      console.log(engine.name(), 'chained', name)
    }
    await page.locator('.readPlayer input').fill('411')
    await page.getByText('10 / 10', { exact: true }).waitFor()
    await click('上一页')
    await page.getByText('9 / 10', { exact: true }).waitFor()
    await click('跟谱翻页')
    await page.getByText('10 / 10', { exact: true }).waitFor()
    await click('关闭')
    await page.locator('input[type=file]').setInputFiles(['public/scores/931.mid', 'public/scores/846.pdf'])
    await page.getByRole('button', { name: '本地 2' }).waitFor()
    await click('找谱 400')
    const title = await page.locator('.wish b').first().textContent()
    const promise = page.waitForEvent('filechooser')
    await page.locator('.wish button').first().click()
    const chooser = await promise
    assert.equal(chooser.isMultiple(), false)
    // An isolated chord is sufficient to exercise association, no external assets.
    await chooser.setFiles({
      name: 'test.musicxml',
      mimeType: 'application/xml',
      buffer: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
</measure></part></score-partwise>`),
    })
    await page.waitForFunction((title) => document.querySelector('h1')?.textContent === title, title)
    await click('关闭')
    await click('曲谱库')
    await click('找谱 400')
    assert.equal(await page.locator('.wish button').first().textContent(), '播放')
    console.log(engine.name(), 'PDF follow, batch and link PASS')
  } finally {
    await browser.close()
  }
}
