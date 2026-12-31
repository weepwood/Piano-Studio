import { lower, type Bar, type Note, type Song } from './model'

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

function profile(notes: readonly Sound[], window?: Bar) {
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
    key: pitchName(key.tonic, fifths) + (key.minor ? ' 小调' : ' 大调'),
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

// Called only on song/bar changes. Use the same performance order as the score,
// including pickups and repeats, without reading or changing the audio clock.
export function harmonyAt(song: Song, index: number): Harmony {
  const meter = song.bars[index]
  const inBar = (bar: Bar) => {
    // tail bounds the search, but only pressed keys contribute to the profile.
    const start = lower(song.notes, bar.start - song.tail, (n) => n.at)
    const end = lower(song.notes, bar.end - 1e-6, (n) => n.at)
    return profile(song.notes.slice(start, end), bar)
  }
  const current = inBar(meter)
  if (!current.chord) return describe(current, meter.fifths)
  // Stop at a key signature change even if the old signature returns soon.
  let from = index,
    to = index
  while (from > 0 && from > index - 5 && song.bars[from - 1].fifths === meter.fifths) from--
  while (to + 1 < song.bars.length && to < index + 5 && song.bars[to + 1].fifths === meter.fifths) to++
  const context = song.bars.slice(from, to + 1).map((b) => (b === meter ? current : inBar(b)))
  return describe(current, meter.fifths, estimateKey(context, meter.fifths))
}
