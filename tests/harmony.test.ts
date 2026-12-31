import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { library } from '../src/library/index'
import { analyzeHarmony, currentSegment, harmonyAt, harmonySegments } from '../src/music/harmony'
import { midi } from '../src/music/midi'
import { assemble, barAt } from '../src/music/model'
import { prelude } from '../src/music/prelude'
import { HarmonyLens } from '../src/ui/HarmonyLens'

function note(pitch: number, at = 0, duration = 1) {
  return { pitch, at, off: at + duration }
}
const chord = (...pitches: number[]) => analyzeHarmony(pitches.map((p) => note(p)))

for (const [quality, name, pitches, spelling] of [
  ['大三', 'C', [48, 64, 67], 'C E G'],
  ['小三', 'Cm', [48, 63, 67], 'C Eb G'],
  ['属七', 'C7', [48, 64, 67, 70], 'C E G Bb'],
  ['大七', 'Cmaj7', [48, 64, 67, 71], 'C E G B'],
  ['小七', 'Cm7', [48, 63, 67, 70], 'C Eb G Bb'],
  ['半减七', 'Cm7b5', [48, 63, 66, 70], 'C Eb Gb Bb'],
  ['减七', 'Cdim7', [48, 63, 66, 69], 'C Eb Gb Bbb'],
  ['挂二', 'Csus2', [48, 62, 67], 'C D G'],
  ['挂四', 'Csus4', [48, 65, 67], 'C F G'],
  ['加九', 'Cadd9', [48, 64, 67, 74], 'C E G D'],
  ['小九', 'Em9', [40, 55, 59, 62, 66], 'E G B D F#'],
] as const) {
  test('和声透镜识别' + quality + '和弦及构成音', () => {
    const h = chord(...pitches)
    assert.equal(h.name, name)
    assert.equal(h.quality, quality)
    assert.equal(h.tones.join(' '), spelling)
    assert.equal(h.reading, undefined, '一个和弦不足以确定调性')
  })
}

test('转位按实际音高读低音与旋律峰值，支持降号调和不同八度的重音', () => {
  const h = chord(74, 57, 42, 66)
  assert.equal(h.name, 'D/F#')
  assert.equal(h.root, 'D')
  assert.equal(h.bass, 'F#2')
  assert.equal(h.melody, 'D5')
  assert.match(h.explanation, /第一转位/)
  const flat = analyzeHarmony([note(50), note(58), note(65)], -2)
  assert.equal(flat.name, 'Bb/D')
  assert.equal(chord(47, 50, 53, 55).name, 'G7/B')
})

test('分解和弦在时间窗内聚合，无需同时按下，不改变输入顺序', () => {
  const notes = [48, 55, 64, 67, 72].map((p, i) => note(p, i, 0.4))
  const before = structuredClone(notes)
  assert.equal(analyzeHarmony(notes).name, 'C')
  assert.deepEqual(notes, before)
})

test('短经过音不冒充七音或九音，延长九音后才改变和弦', () => {
  const triad = [note(48), note(64), note(67)]
  for (const [pitch, name] of [
    [62, 'D'],
    [71, 'B'],
  ] as const) {
    const h = analyzeHarmony([...triad, note(pitch, 0.5, 0.06)])
    assert.equal(h.name, 'C')
    assert.deepEqual(h.extra, [name])
    assert.equal(h.confidence, '中')
  }
  assert.equal(analyzeHarmony([...triad, note(62, 0.5, 0.65)]).name, 'Cadd9')
})

test('空小节、单音、空五度或密集半音不硬编和声和功能', () => {
  for (const notes of [[], [60], [60, 67, 72], Array.from({ length: 12 }, (_, i) => 60 + i)]) {
    const h = chord(...notes)
    assert.equal(h.name, undefined)
    assert.equal(h.reading, undefined)
    assert.equal(h.confidence, '低')
    assert.deepEqual(h.tones, [])
  }
  assert.equal(chord().bass, undefined)
  assert.equal(chord(60).melody, 'C4')
})

function fromLibrary(id: string) {
  const entry = library.find((e) => e.id === id)!
  return midi(readFileSync('public/scores/' + id + '.mid'), entry.title, {
    hands: entry.hands.split('').map((hand) => (hand === 'r' ? 'right' : 'left')),
    pickup: entry.pickup,
  })
}

test('《第六滴雨》开窗八小节保留弱七音、九音和转位，分开和弦外音', () => {
  const song = fromLibrary('sixth-raindrop')
  const bars = song.bars.slice(54, 62).map((bar) => harmonyAt(song, barAt(song, bar.start)))
  assert.deepEqual(
    bars.map((h) => h.name),
    ['Dadd9', 'A/C#', 'Bm7', 'F#m7/A', 'Gmaj7', 'D/F#', 'Em9', 'A7'],
  )
  assert.deepEqual(
    bars.map((h) => h.extra),
    [[], [], ['C#'], [], ['A'], [], ['A'], ['B']],
  )
  assert.deepEqual(
    bars.map((h) => h.reading?.degree),
    ['I', 'V', 'vi', 'iii', 'IV', 'I', 'ii', 'V'],
  )
  assert.ok(bars.every((h) => h.reading?.key === 'D 大调'))
  assert.deepEqual(bars[6].tones, ['E', 'G', 'B', 'D', 'F#'])
  assert.deepEqual(
    bars.slice(5).map((h) => h.reading?.function),
    ['主', '下属', '属'],
  )
})

test('巴赫 BWV 846 无显式调号也能读出开头的主、下属、属、主，副属不硬标', () => {
  const song = prelude()
  const bars = song.bars.slice(0, 6).map((_, i) => harmonyAt(song, i))
  assert.deepEqual(
    bars.map((h) => h.name),
    ['C', 'Dm7/C', 'G7/B', 'C', 'Am/C', 'D7/C'],
  )
  assert.deepEqual(
    bars.slice(0, 4).map((h) => h.reading?.function),
    ['主', '下属', '属', '主'],
  )
  assert.equal(bars[5].reading, undefined)
  // Even an explicit signature cannot establish a key from a single bar.
  const isolated = { ...song, bars: [{ ...song.bars[0], fifths: 0 }] }
  assert.equal(harmonyAt(isolated, 0).reading, undefined)
})

test('《致爱丽丝》弱起计入第 1 小节，零升降号下区分 A 小调和 C 大调', () => {
  const song = fromLibrary('931')
  const bars = song.bars.slice(0, 9).map((_, i) => harmonyAt(song, i))
  assert.deepEqual(
    bars.map((h) => h.name),
    [undefined, undefined, 'Am', 'E', 'Am', undefined, 'Am', 'E', undefined],
  )
  assert.deepEqual(bars[2].reading, { key: 'A 小调', degree: 'i', function: '主' })
  assert.deepEqual(bars[3].reading, { key: 'A 小调', degree: 'V', function: '属' })
})

test('透镜面板按时间定位，显示低音、旋律、功能与解释，换曲后清掉旧结果', () => {
  const song = fromLibrary('sixth-raindrop')
  const view = (s: typeof song, time: number) =>
    renderToStaticMarkup(createElement(HarmonyLens, { song: s, bar: barAt(s, time) }))
  const start = song.bars[59].start
  assert.match(view(song, start - 0.01), /Gmaj7/)
  const markup = view(song, start)
  for (const text of [
    '第 60 小节',
    'D/F#',
    '低音',
    'F#2',
    '旋律最高音',
    'A5',
    'D 大调',
    '主功能',
    '第一转位',
  ]) {
    assert.ok(markup.includes(text), text)
  }
  assert.equal(view(song, start + 0.1), markup)
  assert.match(view(song, song.bars[60].start), /Em9/)
  assert.match(view(song, song.bars[54].start), /Dadd9/)
  const pickup = view(fromLibrary('931'), 0)
  assert.match(pickup, /待辨/)
  assert.doesNotMatch(pickup, /D 大调|主功能|Dadd9/)
})

test('跨小节保留实际按住的低音，排除踏板余响与短暂的连奏重叠', () => {
  const song = prelude()
  const start = song.bars[1].start
  const held = { ...song.notes[0], pitch: 48, off: start + 1, end: start + 1 }
  const voices = [64, 67].map((pitch) => ({
    ...song.notes[0],
    pitch,
    bar: 1,
    at: start,
    off: start + 1,
    end: start + 1,
  }))
  const withHeld = { ...song, notes: [held, ...voices], tail: start + 1 }
  assert.equal(harmonyAt(withHeld, 1).name, 'C')
  for (const off of [start - 0.2, start + 0.01]) {
    const h = harmonyAt({ ...withHeld, notes: [{ ...held, off }, ...voices] }, 1)
    assert.equal(h.name, undefined)
    assert.equal(h.bass, 'E4')
  }
  assert.equal(harmonyAt(withHeld, 2).bass, undefined)
})

test('十二个调的大小三和弦在各转位保持根音与性质', () => {
  for (let root = 48; root < 60; root++) {
    for (const third of [3, 4]) {
      const triad = [root, root + third, root + 7]
      const original = chord(...triad)
      for (let i = 1; i <= 2; i++) {
        const inversion = chord(...triad.map((p, j) => (j < i ? p + 12 : p)))
        assert.equal(inversion.root, original.root)
        assert.equal(inversion.quality, third === 3 ? '小三' : '大三')
        assert.equal(inversion.name, original.name + '/' + original.tones[i])
      }
    }
  }
})

test('均匀的关系大小调交替没有明确的终止式，保留和弦名，略去级数与功能', () => {
  const song = prelude()
  const bars = song.bars.slice(0, 6).map((bar) => ({ ...bar, fifths: 0 }))
  const harmony = [
    [48, 52, 55],
    [45, 48, 52],
    [48, 52, 55],
    [45, 48, 52],
    [53, 57, 60],
    [53, 57, 60],
  ]
  const notes = bars.flatMap((b, i) =>
    harmony[i].map((pitch) => ({
      ...song.notes[0],
      bar: i,
      pitch,
      at: b.start,
      off: b.end,
      end: b.end,
    })),
  )
  const h = harmonyAt({ ...song, bars, notes }, 2)
  assert.equal(h.name, 'C')
  assert.equal(h.reading, undefined)
})

test('月光 2/2 按两个二分拍拆分，定位到后半拍时同时切换低音、级数和解释', () => {
  const song = fromLibrary('moon')
  const [first, second] = harmonySegments(song, 2)
  assert.deepEqual([first.startBeat, first.endBeat, second.startBeat, second.endBeat], [0, 2, 2, 4])
  assert.equal(first.start, song.bars[2].start)
  assert.equal(second.start, first.end)
  assert.equal(second.end, song.bars[2].end)
  assert.deepEqual([first.name, second.name], ['A', 'D/F#'])
  assert.deepEqual([first.confidence, second.confidence], ['高', '高'])
  assert.equal(first.reading?.degree, 'VI')
  assert.deepEqual(second.reading, { key: 'C# 小调', degree: '♭II', function: '下属' })
  assert.equal(harmonyAt(song, 2, second.start).name, 'D/F#')
  const panel = (time: number) => renderToStaticMarkup(createElement(HarmonyLens, { song, bar: 2, time }))
  const early = panel(first.start)
  assert.match(early, /aria-label="本小节和弦进行"/)
  assert.match(early, /aria-current="step" aria-label="第 1 拍，A"/)
  assert.match(early, />→</)
  assert.equal(panel(second.start - 0.001), early)
  const late = panel(second.start)
  assert.match(late, /aria-current="step" aria-label="第 2 拍，D\/F#"/)
  assert.equal((late.match(/aria-current/g) ?? []).length, 1)
  assert.match(late, /F#1/)
  assert.match(late, /第一转位/)
  assert.match(late, /♭II 级/)
  assert.equal(panel(second.start + 0.2), late)
  assert.equal(panel(first.start + 0.1), early)
})

test('卡农开头依据重复低音推测，面板明确低置信度，只列当拍实奏音级', () => {
  const s = fromLibrary('canon')
  const first = harmonySegments(s, 0)
  assert.deepEqual(
    first.map((h) => h.name),
    ['D', 'A', 'Bm', 'F#m'],
  )
  assert.deepEqual(
    first.map((h) => h.tones),
    [['D'], ['A'], ['B'], ['F#']],
  )
  assert.deepEqual(
    first.map((h) => h.reading?.degree),
    ['I', 'V', 'vi', 'iii'],
  )
  assert.ok(first.every((h) => h.confidence === '低' && h.inferred))
  assert.deepEqual(
    harmonySegments(s, 1).map((h) => h.name),
    ['G', 'D', 'G', 'A'],
  )
  const svg = renderToStaticMarkup(createElement(HarmonyLens, { song: s, bar: 0, time: first[2].start }))
  assert.match(svg, /aria-current="step" aria-label="第 3 拍，Bm，推测"/)
  assert.match(svg, /实奏音级/)
  assert.match(svg, /置信度 低/)
  assert.equal((svg.match(/>→</g) ?? []).length, 3)
  // Removing the neighbouring evidence must disable root-based guesses.
  const isolated = { ...s, bars: s.bars.slice(0, 2) }
  assert.equal(harmonySegments(isolated, 0).length, 1)
  assert.equal(
    harmonyAt({ ...s, bars: s.bars.map((b) => ({ ...b, fifths: undefined })) }, 0).inferred,
    undefined,
  )
})

test('分拍跟随小节内部变速，三、四拍连续柱式和弦不合并为扩展和弦', () => {
  const study = (chords: number[][], top = 4, bottom = 4) => {
    const beats = (4 * top) / bottom
    const span = beats / chords.length
    return assemble(
      '分拍测试',
      '',
      chords.flatMap((chord, i) =>
        chord.map((pitch) => ({
          beat: i * span,
          up: (i + 1) * span,
          track: 0,
          velocity: 90,
          pitch,
        })),
      ),
      [{ beat: 0, beats, top, bottom, index: 0, pass: 1 }],
      [
        { beat: 0, bpm: 60 },
        { beat: 1, bpm: 120 },
      ],
      [{ name: '测试' }],
    )
  }
  const c = [48, 52, 55],
    g = [43, 47, 50],
    f = [41, 45, 48]
  const s = study([c, g])
  const frames = harmonySegments(s, 0)
  assert.deepEqual(
    frames.map((h) => [h.name, h.start, h.end]),
    [
      ['C', 0, 1.5],
      ['G', 1.5, 2.5],
    ],
  )
  assert.equal(currentSegment(frames, 1.49).name, 'C')
  assert.equal(currentSegment(frames, 1.5).name, 'G')
  assert.deepEqual(
    harmonySegments(study([c, f, g], 3), 0).map((h) => h.name),
    ['C', 'F', 'G'],
  )
  assert.deepEqual(
    harmonySegments(study([c, f, g, c]), 0).map((h) => h.name),
    ['C', 'F', 'G', 'C'],
  )
  assert.deepEqual(
    harmonySegments(study([c, g], 6, 8), 0).map((h) => h.startBeat),
    [0, 1.5],
  )
  assert.equal(harmonySegments(study([c, [43, 48, 52]]), 0).length, 1)
  assert.equal(harmonySegments(study([c, [43, 50]]), 0).length, 1)
})

test('BWV 846 与第六滴雨开窗逐小节保持单段，低音反复的分解三和弦不拆', () => {
  for (const [s, start, names] of [
    [prelude(), 0, ['C', 'Dm7/C', 'G7/B', 'C']],
    [fromLibrary('sixth-raindrop'), 54, ['Dadd9', 'A/C#', 'Bm7', 'F#m7/A', 'Gmaj7', 'D/F#', 'Em9', 'A7']],
    [fromLibrary('804'), 67, ['C']],
  ] as const) {
    for (const [i, name] of names.entries()) {
      const bar = start + i
      const segments = harmonySegments(s, bar)
      assert.deepEqual(
        segments.map((h) => h.name),
        [name],
      )
      const markup = renderToStaticMarkup(createElement(HarmonyLens, { song: s, bar }))
      assert.doesNotMatch(markup, /lensSequence|aria-current/)
      assert.ok(markup.includes('<strong>' + name + '</strong>'))
    }
  }
})

test('准确性审计第 07 节原 38 格逐项复测，三格缺音或歧义单独保留', () => {
  // Expected panel output, including the three unresolved cases. This is
  // separate from the human targets in the audit, not an accuracy estimate.
  const expected: Record<string, Record<number, string>> = {
    '846': { 1: 'C', 2: 'Dm7/C', 3: 'G7/B' },
    '931': { 1: '待辨', 3: 'Am', 4: 'E' },
    moon: { 1: 'C#m', 2: 'C#m7/B', 3: 'A → D/F#' },
    'b14-3': { 1: 'C#m', 3: 'G#/B#' },
    '38': { 1: 'Em/G', 2: 'Dm7' },
    '39': { 1: 'Am', 2: 'Em7/D' },
    '1647': { 1: 'Db', 2: 'Db' },
    '1679': { 1: 'Gm' },
    '441': { 1: '待辨', 4: 'F' },
    amazing: { 1: '待辨', 2: 'C' },
    zizhu: { 1: '待辨', 2: 'Am7' },
    halfbeat: { 2: 'G', 3: 'Am7' },
    canon: { 1: 'D → A → Bm → F#m' },
    '2035': { 2: 'Fdim' },
    'sixth-raindrop': {
      2: '待辨',
      5: 'G',
      55: 'Dadd9',
      56: 'A/C#',
      57: 'Bm7',
      58: 'F#m7/A',
      59: 'Gmaj7',
      60: 'D/F#',
      61: 'Em9',
      62: 'A7',
    },
  }
  let count = 0
  for (const [id, cases] of Object.entries(expected)) {
    const song = id === '846' ? prelude() : fromLibrary(id)
    for (const [number, target] of Object.entries(cases)) {
      const hs = harmonySegments(song, +number - 1)
      assert.equal(hs.map((h) => h.name ?? '待辨').join(' → '), target, id + ' / ' + number)
      count++
    }
  }
  assert.equal(count, 38)
})
