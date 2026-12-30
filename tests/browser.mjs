import { chromium, webkit } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, relative, extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.mp3': 'audio/mpeg',
  '.pdf': 'application/pdf',
  '.mid': 'audio/midi',
  '.wasm': 'application/wasm',
}
const editions = JSON.parse(await readFile('src/library/editions.json', 'utf8'))
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const f = resolve('dist', '.' + (pathname === '/' ? '/index.html' : pathname))
    if (relative(resolve('dist'), f).startsWith('..')) throw Error()
    const data = await readFile(f)
    res.writeHead(200, { 'Content-Type': mime[extname(f)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const address = 'http://127.0.0.1:' + server.address().port + '/'
const portable = pathToFileURL(resolve('release/弦间钢琴.html')).href
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><work><work-title>导入和弦</work-title></work>
<part-list><score-part id="P1"><part-name>钢琴</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key>
<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
</measure></part></score-partwise>`
const mxl = Buffer.from(
  zipSync({
    'META-INF/container.xml': strToU8(
      '<container><rootfiles><rootfile full-path="sheet.xml"/></rootfiles></container>',
    ),
    'sheet.xml': strToU8(xml),
  }),
)
async function run(engine, url) {
  const browser = await engine.launch()
  const context = await browser.newContext({ viewport: { width: 1360, height: 850 }, hasTouch: true })
  const page = await context.newPage(),
    errors = [],
    network = []
  const full = engine === chromium && url === address
  console.log(engine.name(), url === address ? 'server' : 'portable')
  const find = (x) => page.getByRole('button', { name: x, exact: true }).first()
  const click = (x) => find(x).click()
  const wait = (x) => page.waitForSelector(x)
  const dialog = page.locator('dialog')
  const setFile = (name, buffer) =>
    page.locator('input[type=file]').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
  const pdf = async () => {
    await click('原谱')
    await page.waitForFunction(
      () =>
        document.querySelector('dialog canvas')?.width > 450 &&
        !document.querySelector('dialog [role=status]'),
    )
    const ink = await page.locator('dialog canvas').evaluate((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let sum = 0
      for (let i = 0; i < d.length; i += 28) if (d[i] < 145 && d[i + 3] > 0) sum++
      return sum
    })
    assert(ink > 150, 'empty pdf ' + (await page.locator('h1').textContent()))
    await click('关闭')
  }
  try {
    page.setDefaultTimeout(18000)
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 220)))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(address)) network.push(r.url().slice(0, 90))
    })
    page.on('console', (e) => {
      if (e.type() === 'error') console.log('console', e.text().slice(0, 150))
    })
    await page.addInitScript(() => {
      const f = AudioBufferSourceNode.prototype.start
      window.starts = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 2) window.starts.push([args[0], this.buffer?.duration])
        return f.apply(this, args)
      }
    })
    await page.goto(url)
    await wait('.pianoLabel i.on')
    const range = page.locator('.overview')
    const bounds = await range.boundingBox()
    await page.mouse.click(bounds.x + 2, bounds.y + 10)
    assert.match(await range.getAttribute('aria-valuetext'), /^A0/)
    await range.focus()
    await page.keyboard.press('End')
    assert.match(await range.getAttribute('aria-valuetext'), /C8$/)
    await page.mouse.click(bounds.x + bounds.width * 0.45, bounds.y + 10)
    await click('音名')
    assert.equal(await page.locator('.keys button').count(), await page.locator('.cap em').count())
    await click('音名')
    await click('88 键')
    assert.equal(await page.locator('[data-pitch]').count(), 88)
    await page.keyboard.down('a')
    await page.keyboard.down('d')
    await wait('.keys .manual')
    assert.equal(await page.locator('.manual').count(), 2)
    await page.keyboard.down('Shift')
    await page.keyboard.up('a')
    await page.keyboard.up('d')
    await page.keyboard.up('Shift')
    assert.equal(await page.locator('.manual').count(), 0)
    await page.waitForFunction(() => window.starts.length >= 2)
    if (full) {
      const before = await page.evaluate(() => window.starts.length)
      for (let i = 21; i <= 108; i++) {
        await page.locator('[data-pitch="' + i + '"]').evaluate((e) => e.click())
        await page.waitForFunction((n) => window.starts.length >= n, before + i - 20)
      }
      console.log('88 keys produced real sampled voices')
    }
    await click('局部')
    await click('自动演奏')
    await wait('.keys .down')
    await page.getByRole('combobox', { name: '演奏速度' }).click()
    await page.getByRole('option', { exact: true, name: '1.5×' }).click()
    await click('左手')
    await wait('.play[aria-label="暂停"]')
    await click('暂停')
    await click('双手')
    await click('练习谱')
    await click('下一小节')
    assert.equal(await page.locator('.markers b').textContent(), '2')
    await click('回到开头')
    await click('分段循环')
    await dialog.locator('input').last().fill('1')
    await click('循环演奏')
    await wait('.play[aria-label="暂停"]')
    await page.waitForTimeout(2450)
    assert.equal(await page.locator('.markers b').textContent(), '1')
    await click('暂停')
    await click('分段循环')
    await click('清除循环')
    await click('瀑布流')
    await wait('.rain')
    await click('练习谱')
    await pdf()
    await click('原谱')
    await click('播放原谱演奏')
    await page.waitForFunction(() => Number(document.querySelector('.readPlayer input').value) > 0)
    await click('下一页')
    await page.getByText('4 / 5', { exact: true }).waitFor()
    await click('暂停原谱演奏')
    await click('关闭')
    await click('演奏设置')
    await click('完整 · 16 层')
    await dialog.locator('.colors button').nth(1).click()
    assert.equal(await dialog.locator('.colors button').nth(1).getAttribute('aria-pressed'), 'true')
    await click('试听 C4')
    await click('细腻 · 5 层')
    await dialog.locator('input[type=checkbox]').last().check()
    await click('关闭')
    await click('收藏当前曲目')
    await click('曲谱库')
    await wait('.libraryList .pick')
    assert.equal(await page.locator('.pick').count(), editions.length)
    await click('经典名曲')
    assert.equal(await page.locator('.pick').count(), 38)
    await click('贝多芬奏鸣曲')
    assert.equal(await page.locator('.pick').count(), 102)
    await page.getByRole('combobox', { name: '选择奏鸣曲' }).click()
    await page.getByRole('option', { name: /^第 14 号/ }).click()
    assert.equal(await page.locator('.pick').count(), 3)
    await click('找谱 400')
    await click('动漫音乐')
    assert.equal(await page.locator('.wish').count(), 100)
    await page.getByRole('searchbox').fill('千与千寻')
    assert.equal(await page.locator('.wish').count(), 3)
    await click('内置 ' + editions.length)
    await page.getByRole('searchbox').fill('月光')
    assert.equal(await page.locator('.pick').count(), 5)
    await page.getByRole('combobox', { name: '按作曲家筛选' }).click()
    await page.getByRole('option', { exact: true, name: '贝多芬' }).click()
    assert.equal(await page.locator('.pick').count(), 3)
    await click('清除筛选')
    await page.getByRole('searchbox').fill('贝多芬 月光')
    await page.locator('.pick').first().click()
    await wait('.tuplet')
    await click('下一首')
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === '月光奏鸣曲 · 第二乐章')
    await click('上一首')
    await wait('.tuplet')
    await click('乐章连播')
    await click('原谱')
    await wait('.pages canvas')
    await page.locator('.readPlayer input').fill('142')
    await page.getByText('2 / 3', { exact: true }).waitFor()
    await click('关闭')
    await click('乐章连播')
    await click('曲谱库')
    await click('收藏 1')
    assert.equal(await page.locator('.pick').count(), 1)
    await click('外部 50')
    assert.equal(await page.locator('a.external').count(), 50)
    await click('内置 ' + editions.length)
    await page.getByRole('searchbox').fill('致爱丽丝')
    await page.locator('.pick').click()
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === '致爱丽丝')
    await click('自动演奏')
    await wait('.keys .down')
    await click('暂停')
    await pdf()
    await setFile('local.mid', await readFile('public/scores/931.mid'))
    await click('应用音轨')
    await wait('.rain')
    await click('自动演奏')
    await wait('.keys .down')
    await click('暂停')
    for (const [name, data] of [
      ['simple.musicxml', Buffer.from(xml)],
      ['simple.mxl', mxl],
    ]) {
      await setFile(name, data)
      await click('应用音轨')
      await wait('.staff')
      assert.equal(await page.locator('h1').textContent(), '导入和弦')
      await click('原谱')
      await wait('.pages svg')
      await click('关闭')
    }
    await setFile('bad.mid', Buffer.from('truncated'))
    await wait('.toast')
    assert.equal(await page.locator('h1').textContent(), '导入和弦')
    await click('曲谱库')
    await page.locator('.pick').first().click()
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'C 大调前奏曲')
    for (const width of [390, 320, 700, 768, 1024]) {
      await page.setViewportSize({ width, height: 780 })
      await page.waitForTimeout(80)
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow ' + width,
      )
      const key = page.locator('.keys .white').nth(3)
      const r = await key.boundingBox()
      const n = await page.evaluate(() => window.starts.length)
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height * 0.75)
      await page.waitForFunction((n) => window.starts.length > n, n)
    }
    await page.reload()
    await wait('.pianoLabel i.on')
    assert.equal(await page.locator('.current .heart').getAttribute('aria-pressed'), 'true')
    if (full) {
      await click('演奏设置')
      await click('离线保存')
      await page.getByText(/离线保存完成/).waitFor({ timeout: 30000 })
      await click('关闭')
      await context.setOffline(true)
      await page.reload()
      await wait('.pianoLabel i.on')
      await click('自动演奏')
      await wait('.keys .down')
      await click('暂停')
      for (const [i, e] of editions.entries()) {
        await click('曲谱库')
        await page.locator('.pick').nth(i).click()
        await page.waitForFunction((t) => document.querySelector('h1')?.textContent === t, e.title)
        await wait('.staff')
        await pdf()
        await click('自动演奏')
        await page.waitForFunction(() => Number(document.querySelector('.progress input').value) > 0)
        await click('暂停')
        if ((i + 1) % 10 === 0) console.log('offline load, rasterize score, start playback', i + 1)
      }
      await context.setOffline(false)
      await click('演奏设置')
      await click('清除离线缓存')
      await page.getByText('离线缓存已清除').waitFor()
      assert.equal((await page.evaluate(() => caches.keys())).length, 0)
    }
    assert.deepEqual(network, [])
    assert.deepEqual(errors, [])
    console.log('PASS')
  } catch (e) {
    console.log(
      'last page',
      (
        await page
          .locator('body')
          .innerText({ timeout: 1000 })
          .catch(() => '')
      ).slice(-250),
      errors.slice(-5),
    )
    throw e
  } finally {
    await browser.close()
  }
}
try {
  await run(chromium, portable)
  await run(webkit, portable)
  await run(webkit, address)
  await run(chromium, address)
} finally {
  server.close()
}
