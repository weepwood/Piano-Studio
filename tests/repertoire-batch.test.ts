import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { library, readEdition } from '../src/library'
import { matchesEdition, normalizeSearch } from '../src/library/series'

const pd = 'Public Domain'
const batch = [
  ['1590', '降E大调夜曲', 'CC BY-SA 3.0', 'rl', 0.5],
  ['471', '雨滴前奏曲', pd, 'rl', 0],
  ['1687', '升F小调玛祖卡', 'CC BY 3.0', 'rl', 1],
  ['1959', 'G小调第一叙事曲', 'CC BY-SA 4.0', 'rl', 0],
  ['1647', '降D大调安慰曲', 'CC BY 3.0', 'lr', 0],
  ['1994', '第二阿拉伯风格曲', 'CC BY-SA 4.0', 'rl', 0],
  ['38', '吉姆诺佩蒂第二号', pd, 'lr', 0],
  ['39', '吉姆诺佩蒂第三号', pd, 'lr', 0],
  ['2035', '格诺西恩第一号', 'CC BY-SA 4.0', 'lr', 0],
  ['1679', '无词歌·威尼斯船歌', 'CC BY 3.0', 'lr', 0],
  ['1171', '四季·一月炉边', pd, 'rl', 0],
  ['898', '海滨的呢喃', pd, 'lr', 0],
  ['2080', '古法兰西歌曲', pd, 'rl', 0.5],
  ['1888', '在山魔王的宫殿里', pd, 'rl', 0],
  ['354', '童年情景·异国与异国人', pd, 'rl', 0],
  ['1023', 'F小调音乐瞬间', pd, 'lr', 0],
] as const

test('曲库收录 400 个唯一版本，Mutopia 新增 12 首，另 4 首复用原条目', () => {
  assert.equal(library.length, 400)
  assert.equal(new Set(library.map((e) => e.id)).size, library.length)
  for (const [index, [id, title]] of batch.entries()) {
    const entry = library.find((e) => e.id === id)!
    assert.ok(entry, id)
    assert.equal(library.indexOf(entry) >= 388, index < 12)
    assert.equal(library.filter((e) => e.midHash === entry.midHash && e.pdfHash === entry.pdfHash).length, 1)
    assert.ok(matchesEdition(entry, [normalizeSearch(title)]), title)
    assert.ok(matchesEdition(entry, [normalizeSearch(entry.composer), normalizeSearch(entry.opus)]))
  }
})

test('每份 Mutopia 谱本的转录署名、来源、许可及原件摘要齐备', () => {
  for (const [id, , rights] of batch) {
    const e = library.find((entry) => entry.id === id)!
    assert.equal(e.source, 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=' + id)
    assert.equal(e.rights, rights)
    assert.ok(e.transcription.includes('-' + id + ' · '))
    assert.ok(e.transcription.endsWith(' · ' + rights))
    assert.match(e.transcription, / · (© \d{4} )?[A-Za-z].+ · /)
    if (rights !== pd) {
      const path = rights.includes('SA') ? 'by-sa' : 'by'
      assert.equal(e.reference, 'https://creativecommons.org/licenses/' + path + '/' + rights.slice(-3) + '/')
    }
    for (const ext of ['mid', 'pdf'] as const) {
      const file = readFileSync('public/scores/' + id + '.' + ext)
      assert.equal(file.subarray(0, 4).toString(), ext === 'mid' ? 'MThd' : '%PDF')
      assert.equal(createHash('sha256').update(file).digest('hex'), ext === 'mid' ? e.midHash : e.pdfHash)
    }
  }
})

test('16 首通过正式曲库入口解析，手别与音轨一致，统计、弱起和调号正确', async () => {
  const previous = Reflect.get(globalThis, 'window')
  const files: Record<string, string> = {}
  Reflect.set(globalThis, 'window', { __PIANO_FILES__: files })
  try {
    for (const [id, , , hands, pickup] of batch) {
      const e = library.find((entry) => entry.id === id)!
      const path = 'scores/' + id + '.mid'
      files[path] = readFileSync('public/' + path).toString('base64')
      const song = await readEdition(e)
      assert.deepEqual(song.warnings, [], id)
      assert.equal(e.hands, hands)
      assert.equal(e.pickup, pickup)
      if (pickup) assert.equal(song.bars[0].beats, pickup)
      if (id === '1687') assert.equal(song.bars[0].fifths, 3)
      assert.equal(song.duration, e.duration)
      assert.equal(song.notes.length, e.count)
      assert.equal(song.bars.length, e.measures)
      assert.equal(song.tracks.length, 2)
      for (const track of song.tracks) {
        const upper = /^(up|right|treble|rh)/i.test(track.name)
        assert.equal(track.hand, upper ? 'right' : 'left', id)
      }
      const median = (hand: string) => {
        const pitches = song.notes
          .filter((n) => n.hand === hand)
          .map((n) => n.pitch)
          .sort((a, b) => a - b)
        assert.ok(pitches.length > 0, id)
        return pitches[Math.floor(pitches.length / 2)]
      }
      assert.ok(median('right') > median('left'), id)
    }
  } finally {
    if (previous === undefined) Reflect.deleteProperty(globalThis, 'window')
    else Reflect.set(globalThis, 'window', previous)
  }
})
