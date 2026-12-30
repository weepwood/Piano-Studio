import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const samples = JSON.parse(readFileSync('src/audio/samples.json'))
const ids = Object.fromEntries(Object.entries(samples).map(([id, info]) => [info.sha256, id]))
const url = pathToFileURL(resolve(process.argv[2] || 'release/弦间钢琴.html')).href

for (const [engine, width, quality] of [
  [chromium, 1360, 16],
  [webkit, 390, 5],
]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ viewport: { width, height: 845 } })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    // Identify actual scheduled buffers by file digest, including samples preloaded
    // before play. A cache hit does not imply the mechanism was played.
    await page.addInitScript(
      ({ ids, quality }) => {
        const key = 'xianjian.settings.1'
        if (!sessionStorage.toneTest) {
          sessionStorage.toneTest = '1'
          localStorage.setItem(
            key,
            JSON.stringify({
              quality,
              fav: ['846'],
              volume: 0.75,
              room: 0.19,
              mechanical: 0.65,
            }),
          )
        }
        const buffers = new WeakMap()
        const decode = BaseAudioContext.prototype.decodeAudioData
        BaseAudioContext.prototype.decodeAudioData = async function (a, ...rest) {
          const hash = crypto.subtle.digest('SHA-256', a)
          const buffer = await decode.call(this, a, ...rest)
          const digest = Array.from(new Uint8Array(await hash), (n) => n.toString(16).padStart(2, '0')).join(
            '',
          )
          buffers.set(buffer, ids[digest] || 'reserve')
          return buffer
        }
        window.events = []
        const start = AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.events.push(buffers.get(this.buffer) || 'unknown')
          return start.apply(this, args)
        }
      },
      { ids, quality },
    )
    const slider = (name) => page.getByRole('slider', { name, exact: true })
    const manual = slider('手弹机械声'),
      auto = slider('自动演奏机械声')
    const open = async () => {
      await page.click('.pianoLabel')
      await manual.waitFor()
    }
    const close = async () => {
      await page.keyboard.press('Escape')
      await manual.waitFor({ state: 'hidden' })
    }
    const reset = async () => {
      await page.evaluate(() => {
        window.events = []
      })
    }
    const read = () => page.evaluate(() => window.events)
    const counts = async () => {
      const events = await read()
      assert(!events.includes('unknown'), events.join(','))
      return ['v', 'h-', 'r-', 'pedal'].map((prefix) => events.filter((x) => x.startsWith(prefix)).length)
    }
    const press = async () => {
      await page.keyboard.down('a')
      await page.waitForTimeout(230)
      await page.keyboard.up('a')
    }
    await page.goto(url)
    await page.locator('.pianoLabel .on').waitFor()
    await open()
    assert.equal(await manual.inputValue(), '8')
    assert.equal(await auto.inputValue(), '0')
    assert(
      await auto.evaluate(
        (el) =>
          el.getBoundingClientRect().width > 60 &&
          el.closest('.content').scrollWidth <= el.closest('.content').clientWidth + 1,
      ),
    )
    await close()
    await page.click('.play')
    await page.waitForFunction(() => window.events.filter((x) => x.startsWith('v')).length >= 16)
    await page.click('.play')
    const playing = await counts()
    assert(playing[0] >= 16 && playing[1] > 0 && playing[2] === 0 && playing[3] === 0)
    await reset()
    await press()
    assert.deepEqual(await counts(), [1, 0, 1, 0])
    await reset()
    await page.keyboard.down('Shift')
    await press()
    await page.keyboard.up('Shift')
    const sustained = await counts()
    assert.deepEqual(sustained, [1, 1, 1, 2])
    await reset()
    await page.keyboard.down('a')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.keyboard.up('a')
    assert.deepEqual(await counts(), [1, 0, 0, 0])
    await open()
    await manual.fill('0')
    await auto.fill('24')
    await page.waitForFunction(() => {
      const saved = JSON.parse(localStorage.getItem('xianjian.settings.1'))
      return saved?.autoMechanical === 0.24 && saved.manualMechanical === 0 && saved.fav[0] === '846'
    })
    await page.reload()
    await page.locator('.pianoLabel .on').waitFor()
    await open()
    assert.equal(await auto.inputValue(), '24')
    assert.equal(await manual.inputValue(), '0')
    await close()
    await press()
    assert.deepEqual(await counts(), [1, 0, 0, 0])
    await reset()
    await page.click('.play')
    await page.waitForFunction(() => window.events.some((x) => x.startsWith('r-')))
    await page.click('.play')
    assert.equal((await counts())[3], 0)
    await open()
    await page.getByRole('button', { name: '重置偏好与收藏' }).click()
    assert.equal(await auto.inputValue(), '0')
    assert.equal(await manual.inputValue(), '8')
    await page.locator('.quality.layers button').first().click()
    assert.equal(await manual.count(), 0)
    assert.equal(await auto.count(), 0)
    await page.keyboard.press('Escape')
    await reset()
    await press()
    assert.deepEqual(await counts(), [1, 0, 0, 0])
    assert.deepEqual(errors, [])
    console.log(
      engine.name(),
      quality,
      'layers, automatic / sustained manual [piano, harmonic, release, pedal]',
      playing,
      sustained,
      'OK',
    )
  } finally {
    await browser.close()
  }
}
