import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { library } from '../src/library'
import { midi } from '../src/music/midi'
import { assemble, type Song } from '../src/music/model'
import { practiceBar, splitDuration } from '../src/music/practice'
import { Score } from '../src/ui/Score'
import { layoutScore } from '../src/ui/scoreLayout'

function score(id: string) {
  const e = library.find((entry) => entry.id === id)!
  return midi(readFileSync('public/scores/' + id + '.mid'), e.title, {
    pickup: e.pickup,
    hands: e.hands.split('').map((h) => (h === 'l' ? 'left' : 'right')),
  })
}

function study(notes: number[][], top = 4, bottom = 4) {
  const beats = (top * 4) / bottom
  return assemble(
    '记谱测试',
    '',
    notes.map(([pitch, beat, up, release]) => ({
      pitch,
      beat,
      up,
      release,
      track: 0,
      velocity: 80,
    })),
    [0, 1, 2].map((index) => ({
      beat: index * beats,
      top,
      bottom,
      beats,
      index,
      pass: 1,
    })),
    [{ beat: 0, bpm: 60 }],
    [{ name: '上谱表', hand: 'right' }],
  )
}
const render = (song: Song, index = 0, playing = false) =>
  renderToStaticMarkup(
    createElement(Score, {
      song,
      time: song.bars[index].start,
      playing,
      muted: new Set<number>(),
      jump() {},
    }),
  )

test('跨小节按原按键逐音连线，新的同音、35 ms 内连奏和踏板余响均不连', () => {
  const s = study([
    [60, 2, 6],
    [64, 2, 5],
    [67, 2, 4.034],
    [72, 2, 4, 7],
    [72, 4, 5],
  ])
  const before = structuredClone(s)
  const staff = practiceBar(s, 1)[0]
  const incoming = staff.chords.flatMap((g) =>
    g.heads.filter((h) => h.tieIn).map((h) => [h.note.pitch, g.duration]),
  )
  assert.deepEqual(incoming.sort(), [
    [60, 2],
    [64, 1],
  ])
  const svg = render(s, 1)
  assert.equal((svg.match(/data-tie="bar"/g) ?? []).length, 2)
  assert.equal((svg.match(/data-continuation="true"/g) ?? []).length, 2)
  assert.match(svg, /data-continuation="true">\ue0a3/)
  assert.match(svg, /data-continuation="true">\ue0a4/)
  assert.doesNotMatch(svg, /上小节延音|NaN|Infinity/)
  assert.deepEqual(s, before)
})

test('月光两乐章的八度和三音低音跨行保留空心符头，续页前后有半弧', () => {
  for (const [id, positions, count] of [
    ['moon', [36, 37], 2],
    ['b14-3', [242, 244], 3],
  ] as const) {
    const s = score(id)
    for (const number of positions) {
      const i = number - 1
      const staff = practiceBar(s, i)[1]
      assert.equal(staff.rests.length, 0)
      assert.equal(staff.chords[0].duration, 4)
      assert.equal(staff.chords[0].heads.length, count)
      assert.ok(staff.chords[0].heads.every((h) => h.tieIn))
      const row = layoutScore(s, i - 1, i + 1, 700)
      const arcs = row.bounds[1].ties.filter((a) => a.kind === 'bar')
      assert.equal(arcs.length, count)
      assert.equal(new Set(arcs.map((a) => a.d)).size, count)
      for (const arc of arcs) assert.match(arc.d, /^M.*Q.*Q.*Z$/)
      assert.equal(layoutScore(s, i, i + 1, 460).bounds[1].ties.filter((a) => a.kind === 'in').length, count)
      const svg = render(s, i)
      assert.match(svg, /data-continuation="true">\ue0a2/)
      assert.match(render(s, i, true), /fill="#a55210"[^>]*><circle/)
    }
  }
  const s = score('moon')
  assert.equal((render(s, 35).match(/data-tie="out"/g) ?? []).length, 2)
  assert.equal((render(s, 36).match(/data-tie="in"/g) ?? []).length, 2)
  assert.ok((render(s, 35).match(/class="tuplet"/g) ?? []).length >= 4)
})

test('吉姆诺佩蒂第 10–12 小节持续音画附点二分，另一谱表只在上声部首拍休止', () => {
  const s = score('gymno')
  for (const i of [9, 10, 11]) {
    const [top, bottom] = practiceBar(s, i)
    assert.equal(top.chords.length, 1)
    assert.equal(top.chords[0].duration, 3)
    assert.equal(top.chords[0].heads[0].tieIn, true)
    assert.equal(top.chords[0].heads[0].tieOut, i < 11)
    assert.deepEqual(top.rests, [])
    assert.deepEqual(bottom.rests, [{ beat: 0, duration: 1, voice: 1 }])
  }
})

test('4/4 的切分长音露出强拍，行内连线终点也是定位和换色位置', () => {
  const s = study([
    [60, 0.5, 2.5],
    [64, 1, 3],
  ])
  const b = s.bars[0]
  assert.deepEqual(splitDuration(b, 0, 4), [4])
  assert.deepEqual(splitDuration(b, 0, 2), [2])
  assert.deepEqual(splitDuration(b, 1, 2), [1, 1])
  assert.deepEqual(splitDuration(b, 0.5, 2), [0.5, 1, 0.5])
  const row = layoutScore(s, 0, 1, 460)
  assert.equal(row.bounds[0].ties.filter((t) => t.kind === 'inside').length, 3)
  assert.equal(row.bars[0].points.find((p) => p.beat === 2)?.at, 2)
  assert.equal((render(s).match(/data-tie="inside"/g) ?? []).length, 3)
})

test('6/8 按附点四分拍拆分休止与切分，单声部不补另一个声部的休止', () => {
  const s = study([[67, 2.5, 3]], 6, 8)
  const [treble, bass] = practiceBar(s, 0)
  assert.deepEqual(treble.rests, [
    { beat: 0, duration: 1.5, voice: 0 },
    { beat: 1.5, duration: 1, voice: 0 },
  ])
  assert.equal(bass.rests[0].whole, true)
  assert.deepEqual(splitDuration(s.bars[0], 1, 1.5), [0.5, 1])
  assert.deepEqual(splitDuration(s.bars[0], 0, 3, true), [1.5, 1.5])
  const two = study([
    [60, 0, 4],
    [72, 1, 2],
    [71, 3, 4],
  ])
  const upper = practiceBar(two, 0)[0]
  assert.deepEqual(
    upper.rests.map((r) => [r.voice, r.beat]),
    [
      [1, 0],
      [1, 2],
    ],
  )
  assert.equal(upper.chords[0].voice, 2)
  assert.match(render(two), /data-rest="1" data-voice="1"/)
})

test('极短音独立缩小、保留正拍定位，弱起不补满全小节', () => {
  const graces = study([
    [62, 0.96, 1],
    [64, 1, 2],
  ])
  const svg = render(graces)
  assert.match(svg, /data-grace="true".*?transform="[^"]+scale\(\.62\)/)
  const points = layoutScore(graces, 0, 1, 460).bars[0].points
  const normal = points.find((p) => p.beat === 1)!
  assert.equal(normal.at, 1)
  const plain = layoutScore(study([[64, 1, 2]]), 0, 1, 460).bars[0].points
  assert.equal(normal.x, plain.find((p) => p.beat === 1)!.x)
  assert.ok(normal.x - points.find((p) => p.grace)!.x >= 15)
  const s = score('931')
  const [top, bottom] = practiceBar(s, 0)
  assert.deepEqual(
    top.chords.map((c) => [c.beat, c.duration, c.grace]),
    [
      [0, 0.25, false],
      [0.25, 0.25, false],
    ],
  )
  assert.deepEqual(bottom.rests, [{ beat: 0, duration: 0.5, voice: 0 }])
  assert.equal(layoutScore(s, 0, 1, 460).bounds[0].ties.length, 0)
})

test('第六滴雨开窗保留双手起音和六八拍分组，变拍行首只用当行拍号', () => {
  const s = score('sixth-raindrop')
  for (let i = 54; i < 62; i++) {
    const row = layoutScore(s, i, i + 1, 460)
    const heads = row.bars[0].staffs.flatMap((staff) => staff.groups.flatMap((g) => g.heads))
    assert.equal(heads.filter((h) => !h.tieIn).length, s.notes.filter((n) => n.bar === i).length)
    assert.ok(heads.every((h) => !h.tieIn))
  }
  const bass = layoutScore(s, 54, 55, 460).bars[0].staffs[1].groups
  assert.equal(bass.length, 6)
  assert.deepEqual(
    bass.map((g) => g.beams.length),
    [1, 1, 0, 1, 1, 0],
  )
  const changing = score('1777')
  for (const [i, expected] of [
    [93, '2424'],
    [94, '4444'],
  ] as const) {
    const digits = [...render(changing, i).matchAll(/[\ue080-\ue089]/g)]
      .map((m) => m[0].charCodeAt(0) - 0xe080)
      .join('')
    assert.equal(digits, expected)
  }
})
