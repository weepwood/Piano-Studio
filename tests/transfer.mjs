import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'

const url = pathToFileURL(resolve(process.argv[2] || 'release/弦间钢琴.html')).href
const name = '跨浏览器和弦'
const fileName = name + '.mxl'
const music = Buffer.from(
  zipSync({
    'META-INF/container.xml': strToU8(
      '<container><rootfiles><rootfile full-path="piano.musicxml"/></rootfiles></container>',
    ),
    'piano.musicxml': strToU8(`<?xml version="1.0" encoding="UTF-8"?>
 <score-partwise version="3.1"><work><work-title>${name}</work-title></work>
 <part-list><score-part id="P1"><part-name>钢琴</part-name></score-part></part-list>
 <part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
 <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
 <note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
 </measure></part></score-partwise>`),
  }),
)
let archive
for (const engine of [chromium, webkit]) {
  const b = await engine.launch()
  try {
    const p = await b.newPage({ offline: true })
    p.setDefaultTimeout(18000)
    const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const upload = (name, buffer) =>
      p.locator('input[type=file]').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
    const download = async (name) => {
      const pending = p.waitForEvent('download')
      await click(name)
      return readFile(await (await pending).path())
    }
    await p.goto(url)
    await p.waitForSelector('.pianoLabel i.on')
    if (!archive) {
      await upload(fileName, music)
      await click('应用音轨')
      await click('曲谱库')
      await click('本地 1')
      archive = await download('导出备份')
      assert.equal(archive.subarray(0, 4).toString(), 'XJ13')
    } else {
      await upload('故意截断.xjp', archive.subarray(0, archive.length - 3))
      await p
        .getByText(/备份损坏/)
        .first()
        .waitFor()
      await click('曲谱库')
      await click('本地 0')
      await click('关闭')
      await upload('异机备份.xjp', archive)
      await p.waitForSelector('.myScore')
      await p.reload()
      await p.waitForSelector('.pianoLabel i.on')
      await click('曲谱库')
      await click('本地 1')
    }
    const copy = await download('下载 ' + name)
    assert.deepEqual(copy, music)
    await click('播放 ' + name)
    await p.waitForSelector('.keys .down')
    console.log(engine.name(), 'MXL playback, backup and byte comparison passed')
  } finally {
    await b.close()
  }
}
