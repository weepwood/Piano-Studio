import test from 'node:test'
import assert from 'node:assert/strict'
import { keyboardLayout, fitSong, whiteIndex } from '../src/ui/keys'
import { prelude } from '../src/music/prelude'
import type { Song } from '../src/music/model'
test('音条中心与 88 键及局部键盘的左右边界同轴', () => {
  for (let count = 9; count <= 52; count++) {
    for (let first = 0; first + count <= 52; first++) {
      const layout = keyboardLayout(first, count)
      assert.equal(layout.filter((k) => k.white).length, count)
      for (const [i, key] of layout.entries()) {
        const { pitch, center, width, left } = key
        assert.ok(left >= -1e-8 && left + width <= 1.000001)
        assert.ok(Math.abs(left + width / 2 - center) < 1e-8)
        if (i) assert.ok(layout[i - 1].center < center)
        if (key.white) assert.ok(Math.abs(center - (whiteIndex(pitch) + 0.5 - first) / count) < 1e-8)
        else assert.ok(center > layout[i - 1].center && center < layout[i + 1].center)
      }
    }
  }
})
test('自动音域覆盖两端黑键、最低最高音和集中在高音区的旋律', () => {
  const song = prelude()
  for (const range of [
    [21, 108],
    [22, 106],
    [60, 61],
    [82, 100, 106, 106, 106, 106],
    [21, 21],
    [108, 108],
    song.notes.map((n) => n.pitch),
  ]) {
    const item: Song = { ...song, notes: range.map((pitch) => ({ ...song.notes[0], pitch })) }
    for (const min of [14, 25]) {
      const { first, count } = fitSong(item, min)
      const layout = keyboardLayout(first, count)
      assert.ok(layout[0].pitch <= Math.min(...range))
      assert.ok(layout.at(-1)!.pitch >= Math.max(...range))
    }
  }
})
