import type { Bar, Note, Song } from './model'
import { beatGroup, notesInBar, timeInBar } from './rhythm'

type Sound = Pick<Note, 'pitch' | 'at' | 'off' | 'hand'>
type Evidence = { weights: number[]; low: number; high: number; total: number }
type Key = { tonic: number; minor: boolean }
type Reading = {
  key: string
  degree: string
  function: '主' | '下属' | '属'
}
export type Harmony = {
  name?: string
  root?: string
  quality?: string
  bass?: string
  melody?: string
  tones: string[]
  extra: string[]
  confidence: '高' | '中' | '低'
  reading?: Reading
  explanation: string
}

export type HarmonySegment = Harmony & {
  // Half-open offsets in quarter notes from the barline, plus absolute seconds.
  startBeat: number
  endBeat: number
  start: number
  end: number
  inferred?: boolean
}

// Intervals are semitones above the root. Keep 14 distinct from 2 for naming ninths.
const templates: [string, string, number[]][] = [
  ['', '大三', [0, 4, 7]],
  ['m', '小三', [0, 3, 7]],
  ['dim', '减三', [0, 3, 6]],
  ['aug', '增三', [0, 4, 8]],
  ['sus2', '挂二', [0, 2, 7]],
  ['sus4', '挂四', [0, 5, 7]],
  ['7', '属七', [0, 4, 7, 10]],
  ['maj7', '大七', [0, 4, 7, 11]],
  ['m7', '小七', [0, 3, 7, 10]],
  ['m7b5', '半减七', [0, 3, 6, 10]],
  ['dim7', '减七', [0, 3, 6, 9]],
  ['7sus4', '挂四属七', [0, 5, 7, 10]],
  ['add9', '加九', [0, 4, 7, 14]],
  ['madd9', '小加九', [0, 3, 7, 14]],
  ['9', '属九', [0, 4, 7, 10, 14]],
  ['maj9', '大九', [0, 4, 7, 11, 14]],
  ['m9', '小九', [0, 3, 7, 10, 14]],
]
const letters = 'CDEFGAB'
const natural = [0, 2, 4, 5, 7, 9, 11]
const pc = (n: number) => ((n % 12) + 12) % 12

function pitchName(pitch: number, fifths = 0) {
  const names =
    fifths < 0
      ? 'C Db D Eb E F Gb G Ab A Bb B'
      : fifths > 0
        ? 'C C# D D# E F F# G G# A A# B'
        : 'C C# D Eb E F F# G Ab A Bb B'
  return names.split(' ')[pc(pitch)]
}

function withOctave(name: string, pitch: number) {
  // Count octaves by letter, even for B# and Cb.
  return name + (Math.round((pitch - natural[letters.indexOf(name[0])]) / 12) - 1)
}

// Spell stacked thirds from the root, e.g. C7 has Bb and F#m7 has C#.
function chordSpelling(root: string, pitches: number[], intervals: number[]) {
  return pitches.map((pitch, i) => {
    const step = intervals[i] === 14 || intervals[i] === 2 ? 1 : intervals[i] === 5 ? 3 : i * 2
    const letter = (letters.indexOf(root[0]) + step) % 7
    const delta = pc(pitch - natural[letter] + 6) - 6
    return letters[letter] + (delta > 0 ? '#' : 'b').repeat(Math.abs(delta))
  })
}

function profile(notes: readonly Sound[], window?: Pick<Bar, 'start' | 'end' | 'beats'>) {
  const weights = Array<number>(12).fill(0)
  let low = Infinity,
    high = -Infinity,
    total = 0
  for (const n of notes) {
    const start = window ? Math.max(n.at, window.start) : n.at
    const end = window ? Math.min(n.off, window.end) : n.off
    if (end <= start) continue
    // Keep held keys across a barline, ignoring slight overlaps from legato.
    if (
      window &&
      n.at < window.start - 1e-6 &&
      end - start < (0.1 * (window.end - window.start)) / window.beats
    )
      continue
    low = Math.min(low, n.pitch)
    high = Math.max(high, n.pitch)
    // Key-up excludes pedal tails. Left-hand patterns often outline the harmony.
    const weight = Math.max(0.01, end - start) * (n.hand === 'left' ? 1.2 : 1)
    weights[pc(n.pitch)] += weight
    total += weight
  }
  const evidence = { weights, low, high, total }
  return { ...evidence, chord: total ? match(evidence) : undefined }
}

function match({ weights, low, total }: Evidence) {
  const bass = pc(low)
  let best
  for (let root = 0; root < 12; root++) {
    if (!weights[root]) continue
    for (const [suffix, quality, intervals] of templates) {
      const pitches = intervals.map((i) => pc(root + i))
      if (!pitches.every((p) => weights[p])) continue
      const coverage = pitches.reduce((sum, p) => sum + weights[p], 0) / total
      // Require extra evidence for a seventh or ninth. A brief passing tone
      // shouldn't turn an otherwise clear triad into an extended chord.
      const cost = (intervals.length - 3) * 0.05 + (intervals.includes(14) ? 0.04 : 0)
      const score = coverage - cost + (pitches.includes(bass) ? 0.09 : 0) + (root === bass ? 0.025 : 0)
      if (!best || score > best.score) best = { root, suffix, quality, intervals, pitches, coverage, score }
    }
  }
  return best && best.coverage >= 0.75 ? best : undefined
}

const majorScale = [0, 2, 4, 5, 7, 9, 11]
const minorScale = [0, 2, 3, 5, 7, 8, 10]

// MIDI may supply zero fifths even when the file contains no key signature.
// Look for a local tonic and dominant, including the raised leading tone in minor.
function estimateKey(bars: ReturnType<typeof profile>[], fifths?: number): Key | undefined {
  const sounds = bars.filter((b) => b.total > 0)
  if (sounds.length < 3) return
  const weights = Array<number>(12).fill(0)
  for (const b of sounds) b.weights.forEach((w, i) => (weights[i] += w / b.total / sounds.length))
  if (weights.filter((w) => w > 0.02).length < 5) return

  // With melodic decorations, require bass support before counting a weak fit.
  const chords = sounds.map(({ chord, low }) =>
    chord && (chord.coverage >= 0.85 || chord.root === pc(low)) ? chord : undefined,
  )
  const candidates = []
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const minor of [false, true]) {
      const scale = minor ? minorScale : majorScale
      const fit =
        scale.reduce((s, i) => s + weights[pc(tonic + i)], 0) + (minor ? weights[pc(tonic + 11)] : 0)
      if (fit < 0.87) continue
      // A seventh chord also contains other triads. Count only its own root,
      // including inversions, and give an actual V–I or V–i resolution more weight.
      const home = (c: (typeof chords)[number]) =>
        c?.root === tonic && c.intervals[1] === (minor ? 3 : 4) && c.intervals[2] === 7
      const dominant = (c: (typeof chords)[number]) =>
        c?.root === pc(tonic + 7) && c.intervals[2] === 7 && (c.intervals[1] === 4 || c.suffix === '7sus4')
      const tonics = chords.filter(home).length
      const dominants = chords.filter(dominant).length
      const signature = fifths !== undefined && tonic === pc(fifths * 7 + (minor ? 9 : 0))
      if (!tonics || (!dominants && (!signature || tonics < 2))) continue
      const cadence = chords.some((c, i) => home(c) && pc(sounds[i].low) === tonic && dominant(chords[i - 1]))
      const score =
        fit + (tonics * 0.4 + dominants * 0.25) / sounds.length + (signature ? 0.06 : 0) + (cadence ? 0.1 : 0)
      candidates.push({ tonic, minor, score })
    }
  }
  const [first, second] = candidates.sort((a, b) => b.score - a.score)
  if (!first || (second && first.score - second.score < 0.055)) return
  return first
}

function interpret(key: Key, root: number, pitches: number[], fifths?: number): Reading | undefined {
  const scale = key.minor ? minorScale : majorScale
  const keyName = pitchName(key.tonic, fifths) + (key.minor ? ' 小调' : ' 大调')
  // The major triad on the lowered supertonic has a predominant function.
  if (
    key.minor &&
    pc(root - key.tonic) === 1 &&
    pitches.length === 3 &&
    pc(pitches[1] - root) === 4 &&
    pc(pitches[2] - root) === 7
  )
    return { key: keyName, degree: '♭II', function: '下属' }
  const degree = scale.indexOf(pc(root - key.tonic))
  const dominant = key.minor && degree === 4 && pitches.includes(pc(key.tonic + 11))
  if (
    degree < 0 ||
    pitches.some((p) => {
      const step = pc(p - key.tonic)
      return !scale.includes(step) && !(dominant && step === 11)
    })
  )
    return
  const roman = key.minor
    ? ['i', 'ii°', 'III', 'iv', 'V', 'VI', 'VII']
    : ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']
  // Avoid attributing a dominant function to the natural minor v or VII.
  if (key.minor && ((degree === 4 && !dominant) || degree === 6)) return
  return {
    key: keyName,
    degree: roman[degree],
    function:
      degree === 4 || degree === 6
        ? '属'
        : degree === 1 || degree === 3 || (key.minor && degree === 5)
          ? '下属'
          : '主',
  }
}

export function analyzeHarmony(notes: readonly Sound[], fifths?: number): Harmony {
  return describe(profile(notes), fifths)
}

function describe(bar: ReturnType<typeof profile>, fifths?: number, key?: Key): Harmony {
  const fallback: Harmony = {
    tones: [],
    extra: [],
    confidence: '低',
    explanation: bar.total
      ? '音符不足或和声变化较多，暂不判断和弦。'
      : '本小节没有按键，听听休止留下的空间。',
  }
  if (!bar.total) return fallback
  const { chord } = bar
  // Match the score's default sharp spelling for passing notes in a neutral key.
  const nonChordName = (n: number) => pitchName(n, fifths || 1)
  const noteName = (n: number) => withOctave(nonChordName(n), n)
  if (!chord) return { ...fallback, bass: noteName(bar.low), melody: noteName(bar.high) }

  const { root, suffix, quality, pitches, intervals, coverage } = chord
  let tones = chordSpelling(pitchName(root, fifths), pitches, intervals)
  // Prefer e.g. Ebmaj7 to D#maj7 with a double sharp in a MIDI analysis.
  if (tones.some((tone) => tone.length > 2)) {
    const alternate = chordSpelling(pitchName(root, tones[0].includes('#') ? -1 : 1), pitches, intervals)
    if (alternate.every((tone) => tone.length <= 2)) tones = alternate
  }
  const spelled = (n: number) => tones[pitches.indexOf(pc(n))] ?? nonChordName(n)
  const bass = spelled(bar.low)
  const extra = bar.weights.flatMap((w, i) => (w && !pitches.includes(i) ? [nonChordName(i)] : []))
  const position = pitches.indexOf(pc(bar.low))
  const confidence =
    coverage < 0.85 || position < 0 || extra.length > 2
      ? '低'
      : extra.length || suffix === 'dim7' || suffix === 'aug'
        ? '中'
        : '高'
  const reading = key && confidence !== '低' ? interpret(key, root, pitches, fifths) : undefined
  let explanation = tones.join('、') + ' 组成' + quality + '和弦。'
  if (position > 0 && (intervals[position] === 14 || suffix.includes('sus'))) {
    explanation = '斜线前的 ' + tones[0] + ' 是根音，斜线后的 ' + bass + ' 是低音。'
  } else if (position > 0) {
    const order = ['原位', '第一转位', '第二转位', '第三转位']
    explanation = '根音是 ' + tones[0] + '，' + bass + ' 在最低声部，这是' + order[position] + '。'
  } else if (position < 0) {
    explanation = '低音 ' + bass + ' 在和弦之外，听听它和上方和弦之间的张力。'
  } else if (suffix.includes('sus')) {
    explanation = '用 ' + tones[1] + ' 代替三音，听听这个音悬着、还没落定的感觉。'
  } else if (intervals.includes(14)) {
    explanation =
      '在' + (intervals.length === 4 ? '三' : '七') + '和弦上加一个九音 ' + tones.at(-1) + '，声音更开阔。'
  } else if (reading?.degree === 'V' && key && intervals[1] === 4) {
    explanation =
      '听听 ' + tones[1] + ' 向上靠近 ' + pitchName(key.tonic, fifths) + ' 的感觉，属和弦在等主和弦回应。'
  } else if (intervals.length === 4 && intervals[2] === 7) {
    explanation = '在 ' + tones.slice(0, 3).join('、') + ' 上叠一个 ' + tones[3] + '，听听七音带来的色彩。'
  } else if (reading?.function === '下属') {
    explanation = '试把它接到属和弦，听听紧张感怎样增加。'
  } else if (reading?.degree.toUpperCase() === 'I') {
    explanation = '这是主和弦，乐句落在这里时会有安定感。'
  }
  return {
    name: tones[0] + suffix + (position !== 0 ? '/' + bass : ''),
    root: tones[0],
    quality,
    tones,
    extra,
    confidence,
    reading,
    explanation,
    bass: withOctave(bass, bar.low),
    melody: withOctave(spelled(bar.high), bar.high),
  }
}

type Profile = ReturnType<typeof profile>
type Window = Pick<HarmonySegment, 'start' | 'end' | 'startBeat' | 'endBeat'>
type Frame = Window & { sound: Profile; block?: boolean }
type Beat = { beat: number; time: number; bass?: number }

// A bass attack must be near the beat and last long enough to distinguish it
// from a short lead-in. A held lower note will still take priority in profile().
function pulseGrid(song: Song, bar: Bar, notes: Note[]): Beat[] {
  const unit = beatGroup(bar)
  const count = Math.round(bar.beats / unit)
  if (count < 2 || count > 8 || Math.abs(count * unit - bar.beats) > 1e-5) return []
  return Array.from({ length: count }, (_, i) => {
    const beat = i * unit
    let bass: number | undefined
    for (const n of notes) {
      if (Math.abs(n.beat - bar.beat - beat) > 0.08 * unit || n.length < 0.28 * unit) continue
      if (bass === undefined || n.pitch < bass) bass = n.pitch
    }
    return { beat, time: timeInBar(song, bar, beat), bass }
  })
}

// Try all partitions of the supported beat boundaries (usually 1–3 cuts).
// Charge for every additional chord, and require *both* sides to introduce
// chord tones. This protects arpeggios, inversions and passing sevenths.
function splitFrames(bar: Bar, notes: Note[], grid: Beat[], whole: Profile): Frame[] {
  const single = { start: bar.start, end: bar.end, startBeat: 0, endBeat: bar.beats, sound: whole }
  let best = [single]
  if (!whole.total || !grid.length) return best
  const cuts = grid.filter(
    ({ bass }, i) =>
      i && bass !== undefined && (grid[i - 1].bass === undefined || pc(bass) !== pc(grid[i - 1].bass!)),
  )
  if (!cuts.length) return best
  // A pair of fully struck triads can also spell a single seventh/ninth.
  // Reward the independent attacks only when every chord member is present.
  const unit = beatGroup(bar)
  const blockTones = (beat: number) =>
    new Set(
      notes
        .filter((n) => Math.abs(n.beat - bar.beat - beat) <= 0.08 * unit && n.length >= 0.45 * unit)
        .map((n) => pc(n.pitch)),
    )
  if (
    (whole.chord?.coverage ?? 0) > 0.93 &&
    (blockTones(0).size < 3 || !cuts.some(({ beat }) => blockTones(beat).size >= 3))
  )
    return best
  const edges = [grid[0], ...cuts, { beat: bar.beats, time: bar.end }]
  const frames = new Map<number, Frame | null>()
  function frame(i: number, j: number) {
    const id = i * edges.length + j
    if (frames.has(id)) return frames.get(id)
    const { beat: startBeat, time: start } = edges[i]
    const { beat: endBeat, time: end } = edges[j]
    const sound = profile(notes, { start, end, beats: endBeat - startBeat })
    const c = sound.chord
    const valid =
      c &&
      c.coverage >= 0.88 &&
      c.pitches.includes(pc(sound.low)) &&
      c.pitches.every((p) => sound.weights[p] >= 0.055 * sound.total) &&
      (i === 0 || sound.low === edges[i].bass)
    const struck = valid && c.coverage >= 0.98 ? blockTones(startBeat) : undefined
    const block = struck && c?.pitches.every((p) => struck.has(p))
    const part = valid ? { startBeat, endBeat, start, end, sound, block } : null
    frames.set(id, part)
    return part
  }
  let bestScore = whole.chord?.coverage ?? 0.75
  const path: Frame[] = []
  function visit(i: number, covered: number, total: number) {
    for (let j = edges.length - 1; j > i; j--) {
      const last = j === edges.length - 1
      if (i === 0 && last) continue
      const part = frame(i, j)
      if (!part) continue
      const prev = path.at(-1)?.sound
      const chord = part.sound.chord!
      if (prev) {
        const before = prev.chord!
        if (
          pc(prev.low) === pc(part.sound.low) ||
          before.pitches.every((p) => chord.pitches.includes(p)) ||
          chord.pitches.every((p) => before.pitches.includes(p))
        )
          continue
      }
      path.push(part)
      const weight = total + part.sound.total
      const matched = covered + part.sound.total * chord.coverage
      const penalty = path.every((f) => f.block) ? -0.02 : 0.07
      const score = matched / weight - penalty * (path.length - 1)
      if (last && score > bestScore + 1e-6) {
        bestScore = score
        best = path.slice()
      } else if (!last && path.length < 4) visit(j, matched, weight)
      path.pop()
    }
  }
  visit(0, 0, 0)
  return best
}

// A repeated ground bass can begin with octaves alone. Only suggest diatonic
// triads when the same line returns with supporting thirds/fifths AND there is
// a bass V–I in the same key area. Never add these tones to the observed set.
function groundBass(song: Song, index: number, notes: Note[], grid: Beat[], from: number, to: number) {
  const bar = song.bars[index]
  if (grid.length < 3 || grid.length > 4 || bar.fifths === undefined) return
  const unit = beatGroup(bar)
  const roots = grid.map((b) => (b.bass === undefined ? -1 : pc(b.bass)))
  if (new Set(roots).size < 3 || roots.some((p, i) => p < 0 || p === roots[i - 1])) return
  // A repeated broken triad (including an Alberti bass) is one harmony.
  if (
    roots.some((r) =>
      templates.slice(0, 4).some(([, , intervals]) => roots.every((p) => intervals.includes(pc(p - r)))),
    )
  )
    return
  const tonic = pc(bar.fifths * 7)
  const scale = majorScale.map((s) => pc(tonic + s))
  if (!roots.includes(tonic) || !roots.includes(scale[4]) || !roots.every((p) => scale.includes(p))) return
  const parts = grid.map(({ beat, time, bass }, i) => {
    const end = grid[i + 1]?.time ?? bar.end
    const sound = profile(notes, { start: time, end, beats: unit })
    const degree = scale.indexOf(roots[i])
    const triad = [roots[i], scale[(degree + 2) % 7], scale[(degree + 4) % 7]]
    const supported = notes.some(
      (n) =>
        n.pitch === bass &&
        n.hand === 'left' &&
        Math.abs(n.beat - bar.beat - beat) <= 0.08 * unit &&
        n.length >= 0.65 * unit,
    )
    return { start: time, end, startBeat: beat, endBeat: beat + unit, sound, triad, supported }
  })
  if (
    parts.some(
      ({ sound, triad, supported }, i) =>
        !supported ||
        sound.low !== grid[i].bass ||
        sound.weights.filter(Boolean).length > 2 ||
        sound.weights.some((w, p) => w && !triad.includes(p)),
    )
  )
    return

  let cadence = false,
    corroborated = false
  let previous: number | undefined
  for (let j = from; j <= to; j++) {
    const other = song.bars[j]
    if (other.top !== bar.top || other.bottom !== bar.bottom || other.beats !== bar.beats) {
      previous = undefined
      continue
    }
    const ns = notesInBar(song, other)
    const beats = pulseGrid(song, other, ns)
    for (const { bass } of beats) {
      const root = bass === undefined ? undefined : pc(bass)
      if (previous === scale[4] && root === tonic) cadence = true
      previous = root
    }
    if (index === j || !beats.every(({ bass }, k) => bass !== undefined && pc(bass) === roots[k])) continue
    let support = 0,
      thirds = 0
    for (const [k, { time }] of beats.entries()) {
      const { weights, total } = profile(ns, {
        start: time,
        end: beats[k + 1]?.time ?? other.end,
        beats: unit,
      })
      const [, third, fifth] = parts[k].triad
      if (weights[third] > total * 0.2) thirds++
      if (weights[third] + weights[fifth] > total * 0.2) support++
    }
    if (support >= 2 && thirds) corroborated = true
  }
  if (!cadence || !corroborated) return
  return parts.map(({ sound, triad, supported, ...window }): HarmonySegment => {
    const [root, third] = triad
    const minor = pc(third - root) === 3
    const dim = pc(triad[2] - root) === 6
    const name = pitchName(root, bar.fifths)
    const spelling = chordSpelling(name, triad, [0, minor ? 3 : 4, dim ? 6 : 7])
    const actual = spelling.filter((_, i) => sound.weights[triad[i]])
    return {
      ...window,
      name: name + (dim ? 'dim' : minor ? 'm' : ''),
      root: name,
      quality: dim ? '减三' : minor ? '小三' : '大三',
      bass: withOctave(name, sound.low),
      melody: withOctave(spelling[triad.indexOf(pc(sound.high))], sound.high),
      inferred: true,
      tones: actual,
      extra: [],
      confidence: '低',
      reading: interpret({ tonic, minor: false }, root, triad, bar.fifths),
      explanation: '本拍只听到 ' + actual.join('、') + '，按重复低音和邻近声部推测和弦与级数。',
    }
  })
}

// One immutable performance per Song. Reuse whole-bar profiles in overlapping
// key windows. Only the displayed bar needs beat-level analysis.
const contexts = new WeakMap<Song, Map<number, Profile>>()
export function harmonySegments(song: Song, index: number): HarmonySegment[] {
  const bar = song.bars[index]
  const notes = notesInBar(song, bar)
  let cache = contexts.get(song)
  if (!cache) contexts.set(song, (cache = new Map()))
  const inBar = (i: number) => {
    const b = song.bars[i]
    let sound = cache.get(i)
    if (!sound) {
      sound = profile(i === index ? notes : notesInBar(song, b), b)
      cache.set(i, sound)
    }
    return sound
  }
  let from = index,
    to = index
  while (from > 0 && from > index - 5 && song.bars[from - 1].fifths === bar.fifths) from--
  while (to + 1 < song.bars.length && to < index + 5 && song.bars[to + 1].fifths === bar.fifths) to++
  const grid = pulseGrid(song, bar, notes)
  const inferred = groundBass(song, index, notes, grid, from, to)
  if (inferred) return inferred
  const frames = splitFrames(bar, notes, grid, inBar(index))
  const key =
    frames[0].sound.chord &&
    estimateKey(
      Array.from({ length: to - from + 1 }, (_, i) => inBar(from + i)),
      bar.fifths,
    )
  return frames.map(({ sound, block, ...window }) => ({ ...window, ...describe(sound, bar.fifths, key) }))
}

export function currentSegment(segments: HarmonySegment[], time: number) {
  return segments.findLast((h) => time >= h.start) ?? segments[0]
}

export function harmonyAt(song: Song, index: number, time = song.bars[index].start) {
  return currentSegment(harmonySegments(song, index), time)
}
