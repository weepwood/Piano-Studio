export type Hand = 'right' | 'left'
export interface Note {
  pitch: number
  velocity: number
  track: number
  at: number
  off: number
  end: number
  hand?: Hand
  beat: number
  length: number
  bar: number
  spelling?: string
}
export type Bar = {
  printed?: number
  fifths?: number
  start: number
  end: number
  beat: number
  beats: number
  top: number
  bottom: number
  index: number
  pass: number
}
export type Track = { name: string; hand?: Hand }
export interface Song {
  title: string
  composer: string
  notes: Note[]
  bars: Bar[]
  tracks: Track[]
  duration: number
  tempo: { time: number; bpm: number }[]
  tail: number
  warnings: string[]
  xml?: string
  readOnly?: boolean
  id?: string
  file?: string
  collectionTitle?: string
}
export type RawNote = {
  pitch: number
  velocity: number
  track: number
  beat: number
  up: number
  release?: number
  hand?: Hand
  spelling?: string
}
export type RawBar = {
  printed?: number
  fifths?: number
  beat: number
  beats: number
  top: number
  bottom: number
  index: number
  pass: number
}
export type Tempo = { beat: number; bpm: number }
export const clamp = (n: number, l: number, h: number) => Math.max(l, Math.min(h, n))
export const fmt = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
export const keyName = (n: number) =>
  ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][n % 12] + (Math.floor(n / 12) - 1)
export const isWhite = (n: number) => ![1, 3, 6, 8, 10].includes(n % 12)
export function lower<T>(list: T[], t: number, f: (x: T) => number) {
  let a = 0,
    b = list.length
  while (a < b) {
    const m = (a + b) >>> 1
    if (f(list[m]) < t) a = m + 1
    else b = m
  }
  return a
}
export const barAt = (song: Song, t: number) =>
  clamp(lower(song.bars, t + 1e-6, (x) => x.start) - 1, 0, song.bars.length - 1)
export const bpmAt = (song: Song, t: number) =>
  song.tempo[Math.max(0, lower(song.tempo, t + 1e-6, (x) => x.time) - 1)].bpm
export function tempoMap(items: Tempo[]) {
  const segments = [{ beat: 0, time: 0, bpm: 120 }]
  for (const { beat, bpm } of [...items].sort((a, b) => a.beat - b.beat)) {
    if (!(beat >= 0 && bpm > 0 && bpm < 10000)) throw Error('谱中速度超出可处理范围')
    const last = segments[segments.length - 1]
    if (beat === last.beat) last.bpm = bpm
    else segments.push({ beat, bpm, time: last.time + ((beat - last.beat) * 60) / last.bpm })
  }
  function seconds(beat: number) {
    const s = segments[Math.max(0, lower(segments, beat + 1e-8, (x) => x.beat) - 1)]
    return s.time + ((beat - s.beat) * 60) / s.bpm
  }
  return { seconds, segments }
}
export function assemble(
  title: string,
  composer: string,
  items: RawNote[],
  meters: RawBar[],
  tempos: Tempo[],
  tracks: Track[],
  warnings: string[] = [],
): Song {
  const { seconds, segments } = tempoMap(tempos)
  const bars = meters.map((m) => ({ ...m, start: seconds(m.beat), end: seconds(m.beat + m.beats) }))
  if (!bars.length || !items.length) throw Error('未找到钢琴音域内可演奏的音符')
  let tail = 0,
    duration = bars[bars.length - 1].end
  const notes = items
    .sort((a, b) => a.beat - b.beat || a.pitch - b.pitch)
    .map((x, i) => {
      const at = seconds(x.beat),
        off = Math.max(at + 0.018, seconds(x.up)),
        end = Math.max(off, seconds(x.release ?? x.up))
      if (i >= 160 && at - seconds(items[i - 160].beat) < 0.15) throw Error('音符过于密集，请简化乐谱')
      const bar = Math.max(0, lower(bars, x.beat + 1e-7, (z) => z.beat) - 1)
      duration = Math.max(duration, end)
      tail = Math.max(tail, end - at)
      return {
        pitch: x.pitch,
        at,
        end,
        off,
        velocity: clamp(x.velocity, 1, 127),
        track: x.track,
        hand: x.hand ?? tracks[x.track].hand,
        beat: x.beat,
        length: x.up - x.beat,
        bar,
        spelling: x.spelling,
      }
    })
  if (!Number.isFinite(duration) || duration > 1800 || notes.length > 50000 || bars.length > 5000)
    throw Error('单曲上限为 30 分钟、50000 个音符或 5000 小节')
  return {
    title,
    composer,
    bars,
    notes,
    tracks,
    duration,
    tail,
    warnings,
    tempo: segments.map(({ time, bpm }) => ({ time, bpm })),
  }
}
export function activeNotes(song: Song, t: number) {
  const found: Note[] = []
  for (let i = lower(song.notes, t + 0.00001, (n) => n.at) - 1; i >= 0; i--) {
    const n = song.notes[i]
    if (t - n.at > song.tail) break
    if (t < Math.max(n.off, n.at + 0.06)) found.push(n)
  }
  return found
}
