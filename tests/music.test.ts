import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { midi } from '../src/music/midi'
import { musicXml, openMxl } from '../src/music/xml'
import { prelude } from '../src/music/prelude'
import { activeNotes, barAt, bpmAt, tempoMap } from '../src/music/model'
import { layer, root, type Piano } from '../src/audio/piano'
import { Transport } from '../src/audio/transport'
import { Ports } from '../src/audio/midi-ports'
import samples from '../src/audio/samples.json'
function smf(...tracks: number[][]) {
  return Uint8Array.from([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    tracks.length > 1 ? 1 : 0,
    0,
    tracks.length,
    0,
    96,
    ...tracks.flatMap((t) => [77, 84, 114, 107, 0, 0, 0, t.length + 4, ...t, 0, 255, 47, 0]),
  ])
}
const score = (measures: string) =>
  '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">' +
  measures +
  '</part></score-partwise>'
const measure = (contents: string) => '<measure>' + contents + '</measure>'
const note = (inner = '', step = 'C', chord = false) =>
  '<note>' +
  (chord ? '<chord/>' : '') +
  '<pitch><step>' +
  step +
  '</step><octave>4</octave></pitch><duration>1</duration>' +
  inner +
  '</note>'
test('全部 88 键均可按力度选择根音，音程偏移不超过一个半音', () => {
  for (let n = 21; n <= 108; n++)
    for (const quality of [1, 3, 5, 16] as const) {
      const r = root(n)
      assert(Math.abs(r - n) <= 1)
      const keys = new Set()
      for (let v = 1; v <= 127; v++) {
        const id = 'v' + layer(v, quality) + '-' + r
        keys.add(id)
        assert(id in samples)
      }
      assert.equal(keys.size, quality)
    }
})
test('变速点之间按实际四分音符积分，段首速度不延用上一段', () => {
  const map = tempoMap([
    { beat: 1, bpm: 60 },
    { beat: 0, bpm: 120 },
    { beat: 3, bpm: 90 },
  ])
  assert.equal(map.seconds(1), 0.5)
  assert.equal(map.seconds(2), 1.5)
  assert.equal(map.seconds(6), 4.5)
  assert.throws(() => tempoMap([{ beat: 1, bpm: -1 }]))
})
test('MIDI 1 型的跨轨速度、拍号与延音踏板', () => {
  const data = smf(
    [0, 255, 88, 4, 3, 2, 24, 8, 96, 255, 81, 3, 15, 66, 64],
    [0, 144, 60, 74, 0, 176, 64, 127, 96, 128, 60, 0, 96, 176, 64, 0],
  )
  const s = midi(data, 'test')
  assert.equal(s.notes[0].off, 0.5)
  assert.equal(s.notes[0].end, 1.5)
  assert.equal(s.duration, 1.5)
  assert.equal(s.bars[0].top, 3)
  assert.equal(bpmAt(s, 0.5), 60)
  assert.equal(activeNotes(s, 0.7).length, 0)
})
test('MIDI 0 型连续状态、同音重叠、滤除鼓声与琴外音', () => {
  const s = midi(
    smf([0, 153, 38, 110, 0, 144, 12, 80, 0, 60, 80, 48, 60, 70, 48, 60, 0, 48, 60, 0]),
    '单音',
  )
  assert.deepEqual(
    s.notes.map((n) => [n.at, n.off]),
    [
      [0, 0.5],
      [0.25, 0.75],
    ],
  )
  assert.match(s.warnings[0], /1 个鼓声和 1 个音域外音符/)
})
test('截断、SMPTE 及错误标签拒绝导入', () => {
  assert.throws(() => midi(smf([0, 144, 60, 99]).slice(0, -1), 'file'))
  const s = smf([])
  s[12] = 128
  assert.throws(() => midi(s, 'file'), /PPQ/)
  assert.throws(() => musicXml('<foo/>', 'file'), /partwise/)
  assert.throws(() => musicXml('<!DOCTYPE x [<!ENTITY y "x">]><x/>', 'file'), /实体/)
})
test('MusicXML 上下谱表、和弦、跨小节连音与速度', () => {
  const s = musicXml(
    score(
      measure(
        '<attributes><divisions>1</divisions><staves>2</staves></attributes><sound tempo="60"/>' +
          note('<tie type="start"/><staff>1</staff>') +
          note('<staff>1</staff>', 'E', true) +
          '<backup><duration>1</duration></backup>' +
          note('<staff>2</staff>', 'G'),
      ) + measure(note('<tie type="stop"/><staff>1</staff>')),
    ),
    '和弦',
  )
  assert.equal(s.notes.length, 3)
  assert.equal(s.notes[0].off, 2)
  assert.deepEqual(
    s.notes.map((n) => n.hand),
    ['right', 'right', 'left'],
  )
  assert.equal(s.notes[1].at, 0)
  assert.equal(s.duration, 2)
})
test('反复与一二房按演出顺序展开，复杂跳转降级为只读', () => {
  const a = measure('<barline><repeat direction="forward"/></barline>' + note())
  const b = measure(
    '<barline><ending type="start" number="1"/></barline>' +
      note() +
      '<barline><ending type="stop" number="1"/><repeat direction="backward"/></barline>',
  )
  const c = measure('<barline><ending type="start" number="2"/></barline>' + note())
  const s = musicXml(score(a + b + c), '反复')
  assert.deepEqual(
    s.bars.map((b) => b.index),
    [0, 1, 0, 2],
  )
  assert.equal(s.notes.length, 4)
  assert(musicXml(score(measure('<sound dacapo="yes"/>' + note())), '只读').readOnly)
})
test('MXL 优先依容器清单选取主谱并拒绝无效路径', () => {
  const xml = score(measure(note()))
  const container = strToU8(
    '<container><rootfiles><rootfile full-path="main.xml"/></rootfiles></container>',
  )
  const z = zipSync({
    'META-INF/container.xml': container,
    'other.xml': strToU8('xxx'),
    'main.xml': strToU8(xml),
  })
  assert.equal(openMxl(z), xml)
  assert.throws(() => openMxl(zipSync({ '../evil': strToU8('x') })), /无效路径/)
  assert.throws(() => openMxl(z.slice(0, 6)))
})
test('BWV 846 共 35 小节，尾音和段落边界', () => {
  const s = prelude()
  assert.equal(s.notes.length, 549)
  assert.equal(s.bars.length, 35)
  assert.equal(barAt(s, s.bars[1].start), 1)
  assert.equal(activeNotes(s, s.duration).length, 0)
})
test('模拟音频时钟连续循环 100 次、独奏和反复定位', async () => {
  let tick = () => {}
  const undo = Reflect.get(globalThis, 'window')
  Reflect.set(globalThis, 'window', {
    setInterval: (cb: () => void) => {
      tick = cb
      return 0
    },
  })
  try {
    const events: number[][] = []
    const engine = {
      time: 0,
      midi: {},
      stopAuto() {},
      async prepare() {},
      async enable() {},
      schedule(...e: number[]) {
        events.push(e)
      },
    }
    const s = midi(smf([0, 144, 60, 100, 96, 128, 60, 0], [0, 144, 64, 66, 96, 128, 64, 0]), '和弦')
    const t = new Transport(engine as unknown as Piano, s)
    t.select([0])
    t.setLoop(true, { a: 0, b: 0.5 })
    t.setSpeed(2)
    await t.play()
    for (let i = 0; i <= 997; i++) {
      engine.time = i * 0.025
      tick()
    }
    assert.equal(events.length, 101)
    for (const [i, e] of events.entries()) {
      assert.equal(e[0], 60)
      assert(Math.abs(e[2] - (0.045 + i * 0.25)) < 1e-6)
    }
    t.pause()
    const n = events.length
    tick()
    assert.equal(events.length, n)
    for (let i = 0; i < 20; i++) {
      t.seek(i / 50)
      await t.play()
      assert(Math.abs(t.position - i / 50) < 1e-6)
      t.pause()
    }
    t.setLoop(false)
    t.seek(0.4)
    await t.play()
    engine.time += 1
    tick()
    assert.equal(t.status, 'paused')
    assert.equal(t.position, s.duration)
  } finally {
    Reflect.set(globalThis, 'window', undo)
  }
})
test('MIDI 输出停止时撤回预发送并关闭踏板与余音', () => {
  const out = new Ports(),
    events: number[][] = []
  out.output = {
    send: (e: number[]) => events.push(e),
    clear: () => events.push([]),
  } as unknown as MIDIOutput
  out.active.set(60, 30)
  out.panic()
  assert.deepEqual(events, [[], [128, 60, 0], [176, 64, 0], [176, 123, 0], [176, 120, 0]])
})
import { keyAlteration, placement, signatureRows } from '../src/music/notation'
import { shapeDynamics } from '../src/music/dynamics'
test('高低音谱号、五个降号及跨八度等音记法', () => {
  assert.equal(placement({ pitch: 60, hand: 'right' }).steps, 6)
  assert.equal(placement({ pitch: 60, hand: 'left' }).steps, -6)
  assert.equal(placement({ pitch: 71 }).steps, 0)
  assert.equal(placement({ pitch: 50 }).steps, 0)
  assert.equal(placement({ pitch: 61 }, -5).row, 29)
  assert.equal(placement({ pitch: 61 }, -5).acc, -1)
  assert.equal(placement({ pitch: 59 }, -6).row, 28)
  assert.equal(keyAlteration(29, -5), -1)
  assert.deepEqual(signatureRows(-5, false), [2, -1, 3, 0, 4])
  const s = midi(smf([0, 255, 89, 2, 251, 0, 0, 144, 60, 65, 96, 128, 60, 0]), 'flat')
  assert.equal(s.bars[0].fifths, -5)
})
test('自动力度仅用于等力度的内置版本，保留本地原稿', () => {
  const s = midi(smf([0, 144, 60, 127, 0, 144, 64, 127, 96, 128, 60, 0, 0, 128, 64, 0]), '和弦')
  s.notes[0].hand = 'left'
  s.notes[1].hand = 'right'
  assert.equal(shapeDynamics(s), undefined)
  s.id = 'example'
  const values = shapeDynamics(s)!
  assert(values[0] < values[1])
  assert(s.notes.every((n) => n.velocity === 127))
  assert.equal(shapeDynamics(prelude()), undefined)
})

import { amplitude, damperTail, colors } from '../src/audio/acoustics'
test('力度曲线随输入单调递增，高音无制音器，半踏板延长余音', () => {
  for (const p of [21, 48, 60, 76, 95, 108]) {
    let previous = 0
    for (let v = 1; v <= 127; v++) {
      const a = amplitude(p, v, 0.12)
      assert(a > previous && a < 1)
      previous = a
    }
  }
  assert(damperTail(48, 0.3) > damperTail(69, 0.3))
  assert(damperTail(60, 0.3, 0.7) > damperTail(60, 0.3))
  assert(damperTail(88, 0.3) > damperTail(87, 0.3))
  assert(colors.clear.air < colors.concert.air && colors.concert.air < colors.mellow.air)
})
