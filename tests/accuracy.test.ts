import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { library } from '../src/library'
import { beethoven, pageFor } from '../src/library/series'
import { midi } from '../src/music/midi'
import { playbackRatio, stretch } from '../src/audio/acoustics'
import info from '../src/audio/samples.json'
import checks from './midi-reference.json'
import score from './score-proof.json'

test(`交叉读取 ${library.length - 1} 个 MIDI，逐轨核对音高、手别与起音位置的有序摘要`, () => {
  let n = 0
  for (const e of library) {
    if (e.id === '846') continue
    const ref = checks[e.id as keyof typeof checks]
    assert('ppq' in ref)
    const s = midi(readFileSync('public/scores/' + e.id + '.mid'), e.title, {
      hands: e.hands.split('').map((x) => (x === 'r' ? 'right' : 'left')),
      pickup: e.pickup,
    })
    const events = s.notes
      .map((x) => [Math.round(x.beat * ref.ppq), x.pitch, x.hand === 'right' ? 1 : 0])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    const digest = createHash('sha256')
      .update(events.map((v) => v.join(',') + '\n').join(''))
      .digest('hex')
    assert.equal(digest, ref.digest, e.id)
    if (e.id in score) {
      const expected = score[e.id as keyof typeof score]
      assert.equal(digest, expected.onsets)
      assert.equal(s.bars.length, expected.bars)
      assert.equal(s.notes.length, expected.notes)
      if (e.id === 'b14-3') {
        const b = s.bars.map((b) => b.printed)
        assert.deepEqual(b.slice(63, 67), [64, 65, 2, 3])
        assert.deepEqual(b.slice(126, 130), [63, 64, 66, 67])
        assert.equal(b.filter((x) => x === 188).length, 1)
        assert.equal(pageFor(e.id, 188), 10)
      }
    }
    n++
  }
  assert.equal(n, library.length - 1)
})
test('32 首贝多芬钢琴奏鸣曲有序排列，每乐章恰好一次', () => {
  const ids = beethoven.flat().map((e) => e.id)
  assert.equal(beethoven.length, 32)
  assert.equal(ids.length, 102)
  assert.equal(new Set(ids).size, 102)
  for (const group of beethoven)
    group.forEach((e, j) => assert(e.title.endsWith('第' + '一二三四'[j] + '乐章'), e.title))
})
test('实测音分校正后 480 个力度层均与目标伸展曲线相符', () => {
  let n = 0
  for (const [k, b] of Object.entries(info)) {
    if (!('cents' in b)) continue
    const root = Number(k.split('-')[1])
    for (const p of [root - 1, root, root + 1]) {
      const correction: number = 1200 * Math.log2(playbackRatio(p, root, b.cents))
      assert(Math.abs(correction + b.cents + (root - p) * 100 - stretch(p)) < 1e-6)
    }
    n++
  }
  assert.equal(n, 480)
  assert.equal(stretch(69), 0)
})
