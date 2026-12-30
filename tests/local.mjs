import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const url = pathToFileURL(resolve('release/弦间钢琴.html')).href
const parent = await mkdtemp(join(tmpdir(), 'xianjian-test-'))
async function test(engine) {
  const dir = join(parent, engine.name())
  let context, page
  const errors = []
  const start = async () => {
    context = await engine.launchPersistentContext(dir, {
      viewport: { width: 1320, height: 830 },
      offline: true,
    })
    page = context.pages()[0] || (await context.newPage())
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.goto(url)
    await page.waitForSelector('.pianoLabel i.on')
  }
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const input = () => page.locator('input[type=file]')
  const shot = async (name) => {
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, name + '.png') })
  }
  const local = async (n) => {
    await click('曲谱库')
    await click('本地 ' + n)
  }
  const title = '本地测试'
  const xml = Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${title}</work-title></work><part-list><score-part id="p"><part-name>Piano</part-name></score-part></part-list><part id="p"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`,
  )
  const testFile = {
    name: '琴谱.xml',
    mimeType: 'application/xml',
    buffer: xml,
  }
  const mid = {
    name: '声部.mid',
    mimeType: 'audio/midi',
    buffer: await readFile('public/scores/931.mid'),
  }
  const pdf = {
    name: '扫描.pdf',
    mimeType: 'application/pdf',
    buffer: await readFile('public/scores/846.pdf'),
  }
  const linked = { ...testFile, name: '晴天.musicxml' }
  try {
    await start()
    await input().setInputFiles(mid)
    await page.locator('.mix input').first().uncheck()
    await click('应用音轨')
    await input().setInputFiles([
      testFile,
      pdf,
      linked,
      testFile,
      { ...mid, name: 'broken.mid', buffer: Buffer.from('bad') },
    ])
    await page.waitForSelector('.myScore')
    assert.equal(await page.locator('.myScore').count(), 4)
    await click('关闭')
    await context.close()
    await start()
    await local(4)
    await shot('local-' + engine.name())
    assert.equal(await page.getByText('可演奏 3', { exact: true }).count(), 1)
    console.log(engine.name(), 'after browser restart', await page.locator('.hint').innerText())
    await click('播放 声部')
    await page.waitForSelector('.keys .down')
    await click('暂停')
    await local(4)
    await page.locator('.myScore .pick').filter({ hasText: '声部' }).click()
    assert.equal(await page.locator('.mix input').first().isChecked(), false)
    await click('关闭')
    await local(4)
    await page.locator('.myScore .pick').filter({ hasText: '扫描.pdf' }).click()
    await page.waitForSelector('.pages canvas')
    await click('关闭')
    await local(4)
    const download = page.waitForEvent('download')
    await click('导出备份')
    const archive = await (await download).path()
    for (const x of ['声部', '扫描.pdf', title, '晴天']) {
      await click('移除 ' + x)
      await click('确认移除')
      await page.getByRole('button', { name: '移除 ' + x, exact: true }).waitFor({ state: 'detached' })
    }
    await page.reload()
    await page.waitForSelector('.pianoLabel i.on')
    await local(0)
    await click('关闭')
    await input().setInputFiles({
      name: 'backup.xjp',
      mimeType: 'application/octet-stream',
      buffer: await readFile(archive),
    })
    await page.waitForSelector('.myScore')
    await click('关闭')
    await page.reload()
    await page.waitForSelector('.pianoLabel i.on')
    await local(4)
    await page.setViewportSize({ width: 340, height: 758 })
    await shot('local-mobile-' + engine.name())
    await page.locator('.tabs button').last().click()
    await click('可直接播放 1')
    assert.equal(await page.locator('.wish').count(), 1)
    await page.getByRole('searchbox').fill('晴天')
    await page.locator('.wish button').first().click()
    await page.waitForSelector('.keys .down')
    assert.equal(await page.locator('h1').textContent(), '晴天')
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'local PASS')
  } catch (e) {
    console.log('last', (await page.locator('body').innerText()).slice(-440), errors)
    throw e
  } finally {
    await context?.close()
  }
}
try {
  for (const b of [chromium, webkit]) await test(b)
} finally {
  await rm(parent, { recursive: true, force: true })
}
