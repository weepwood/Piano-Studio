import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Transport } from '../src/audio/transport'
import type { Piano } from '../src/audio/piano'
import { library } from '../src/library'
import { matchesEdition, normalizeSearch } from '../src/library/series'
import { midi } from '../src/music/midi'
import { staffWindow, staffContinues } from '../src/music/notation'
import { prelude } from '../src/music/prelude'

function score(id: string) {
  const e = library.find((entry) => entry.id === id)!
  return midi(readFileSync('public/scores/' + id + '.mid'), e.title, {
    pickup: e.pickup,
    hands: e.hands.split('').map((h) => (h === 'l' ? 'left' : 'right')),
  })
}

test('1.5 倍速 A–B 循环保留 B 前最后 3 毫秒内的起音，按边界释放，排除 B 处起音', async () => {
  const previous = Reflect.get(globalThis, 'window')
  let tick = () => {}
  Reflect.set(globalThis, 'window', {
    setInterval(fn: () => void) {
      tick = fn
      return 0
    },
  })
  try {
    for (const id of ['k331-1', '225', '779']) {
      const s = score(id)
      const i = Math.floor(s.bars.length / 2)
      const a = s.bars[i].start,
        b = s.bars[i + 1].end,
        span = (b - a) / 1.5
      const expected = s.notes.filter((n) => n.at >= a && n.at < b - 1e-8)
      assert.ok(expected.some((n) => (b - n.at) / 1.5 <= 0.003))
      const calls: { p: number; at: number; d: number }[] = []
      const piano = {
        time: 0,
        midi: {},
        async enable() {},
        async prepare() {},
        stopAuto() {},
        schedule(p: number, _v: number, at: number, d: number, off: number) {
          if (!off && at < 0.045 + span * 2 - 1e-8) calls.push({ p, at, d })
        },
      }
      const t = new Transport(piano as unknown as Piano, s)
      t.setSpeed(1.5)
      t.setLoop(true, { a, b })
      await t.play()
      for (let k = 1; k <= (2 * span + 0.1) * 40; k++) {
        piano.time = k / 40
        tick()
      }
      t.pause()
      assert.deepEqual(
        calls.map((c) => c.p),
        [...expected, ...expected].map((n) => n.pitch),
        id,
      )
      for (const [j, call] of calls.entries()) {
        const n = expected[j % expected.length]
        const start = 0.045 + Math.floor(j / expected.length) * span
        assert.ok(Math.abs(call.at - start - (n.at - a) / 1.5) < 1e-7)
        assert.ok(
          call.d > 0.0001 && Math.abs(call.at + call.d - start - (Math.min(n.end, b) - a) / 1.5) < 1e-7,
        )
      }
    }
  } finally {
    if (previous === undefined) Reflect.deleteProperty(globalThis, 'window')
    else Reflect.set(globalThis, 'window', previous)
  }
})

test('练习谱遇到拍号或调号变化分行，窄屏、宽屏和末行均包含当前小节', () => {
  const debussy = score('1777')
  assert.deepEqual(staffWindow(debussy.bars, 93, 920), { start: 93, end: 94 })
  assert.deepEqual(staffWindow(debussy.bars, 94, 920), { start: 94, end: 96 })
  for (const s of [debussy, score('turkish'), score('299'), prelude()]) {
    for (const w of [460, 700, 1024]) {
      for (const [i, b] of s.bars.entries()) {
        const { start, end } = staffWindow(s.bars, i, w)
        assert.ok(start <= i && end > i && end <= s.bars.length)
        for (const item of s.bars.slice(start, end)) {
          assert.deepEqual([item.top, item.bottom, item.fifths], [b.top, b.bottom, b.fifths])
        }
      }
    }
  }
})

test('作品号简写和柴可夫斯基的两种常用译名均可检索', () => {
  const find = (q: string) =>
    library.filter((e) => matchesEdition(e, q.split(/\s+/).map(normalizeSearch))).map((e) => e.id)
  assert.ok(find('舒曼 Op.15 No.7').includes('504'))
  assert.ok(find('格里格 Op.46 No.2').includes('246'))
  assert.ok(find('格里格 Op.65').includes('781'))
  for (const id of ['232', '233', '234']) assert.ok(find('库劳 Op.20').includes(id))
  assert.deepEqual(find('柴科夫斯基'), find('柴可夫斯基'))
  assert.equal(find('柴可夫斯基').length, 6)
})

test('月光第一乐章第 36–37 小节的低音持续按住，单独踏板余响不算延音', () => {
  const s = score('moon')
  for (const index of [35, 36]) {
    const b = s.bars[index]
    assert.equal(
      s.notes.some((n) => n.bar === index && n.hand === 'left'),
      false,
    )
    assert.ok(staffContinues(s, b, false))
    const released = { ...s, notes: s.notes.map((n) => ({ ...n, off: Math.min(n.off, b.start) })) }
    assert.equal(staffContinues(released, b, false), false)
  }
  assert.equal(staffContinues(s, s.bars[0], false), false)
})

test('同音重复按键按 FIFO 放键，零力度、延音与缺失放键分开处理', () => {
  const data = [
    0, 0xb0, 64, 127, 0, 0x90, 60, 65, 24, 60, 80, 24, 60, 0, 24, 0x80, 60, 0, 24, 0xb0, 64, 0, 0, 0x90, 62,
    70, 24, 0xff, 47, 0,
  ]
  const bytes = Uint8Array.from([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    0,
    96,
    77,
    84,
    114,
    107,
    0,
    0,
    0,
    data.length,
    ...data,
  ])
  const s = midi(bytes, '校验')
  assert.deepEqual(
    s.notes.map((n) => [n.pitch, n.velocity, n.beat, n.length, n.end]),
    [
      [60, 65, 0, 0.5, 0.5],
      [60, 80, 0.25, 0.5, 0.5],
      [62, 70, 1, 0.25, 0.625],
    ],
  )
  assert.deepEqual(s.warnings, ['未配对的按键按十六分音符处理'])
})
