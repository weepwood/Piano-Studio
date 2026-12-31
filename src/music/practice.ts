import type { Bar, Note, Song } from './model'
import { heldAcross, placement } from './notation'
import { beatGroup, notesInBar } from './rhythm'

// 0 is a single voice, 1 and 2 are the upper and lower voices on ONE staff.
export type Voice = 0 | 1 | 2
export type Head = {
  note: Note
  tieIn: boolean
  tieOut: boolean
}
export type Chord = {
  beat: number
  duration: number
  voice: Voice
  heads: Head[]
  grace: boolean
  triplet: boolean
}
export type Rest = {
  beat: number
  duration: number
  voice: Voice
  whole?: boolean
}
export type PracticeStaff = { upper: boolean; chords: Chord[]; rests: Rest[] }

const eps = 1e-6
const near = (a: number, b: number) => Math.abs(a - b) < eps
const aligned = (value: number, unit: number) => near(value / unit, Math.round(value / unit))
const values = [6, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.125]

// Preserve ordinary full beats, dotted notes and aligned half measures. Reveal
// syncopation and the middle of 4/4. Rests cannot obscure compound beat groups.
export function splitDuration(bar: Bar, start: number, duration: number, rest = false) {
  if (!aligned(start, 0.125) || !aligned(duration, 0.125)) return [duration]
  const unit = beatGroup(bar)
  const compound = unit > 4 / bar.bottom
  const result: number[] = []
  let left = duration
  while (left >= 0.125) {
    const beat = start + duration - left
    const fits = (d: number) => {
      if (d > left) return false
      if (beat === 0 && d === bar.beats && !rest && bar.beats === (4 * bar.top) / bar.bottom) return true
      if (compound) {
        const inside = beat % unit
        return inside + d <= unit && aligned(inside, Math.min(d, 4 / bar.bottom))
      }
      // In simple time a half rest may cover either half of a four-beat bar.
      if (rest && d > unit && !(bar.top === 4 && d === unit * 2 && aligned(beat, d))) return false
      if (d === 3 && beat === 0 && !rest && unit >= 1) return true
      if (d > unit && !aligned(beat, unit)) return false
      for (const pulse of [1, 0.5]) {
        if (d < pulse && !aligned(beat, pulse) && (beat % pulse) + d > pulse) return false
      }
      if (d === 0.75 && aligned(beat + d, 1)) return true
      if (bar.top === 4 && beat < 2 * unit && beat + d > 2 * unit) return false
      const base = [6, 3, 1.5, 0.75, 0.375].includes(d) ? d / 1.5 : d
      return aligned(beat, Math.min(base, unit))
    }
    const d = values.find(fits) ?? 0.125
    result.push(d)
    left -= d
  }
  return result
}

function snap(beat: number) {
  const grid = Math.round(beat * 8) / 8
  if (Math.abs(beat - grid) < 0.03) return grid
  const third = Math.round(beat * 6) / 6
  return Math.abs(beat - third) < 0.008 ? third : beat
}

// Treat articulation separately from written length. A detached eighth can
// stop a little early and a legato sixteenth can run into the next attack.
function writtenLength(length: number, spacing: number) {
  if (spacing > 0 && spacing <= 1 && length >= spacing * 0.77 && length <= spacing * 1.4) return spacing
  if (length >= 1 && Math.abs(length - Math.round(length * 2) / 2) <= 0.14) return Math.round(length * 2) / 2
  if (length >= 0.875) return Math.round(length * 4) / 4
  if (length >= 0.64) return 0.75
  if (length >= 0.41) return 0.5
  if (length >= 0.36) return 0.375
  return length >= 0.19 ? 0.25 : 0.125
}

type Attack = {
  beat: number
  duration: number
  notes: Note[]
  voice: Voice
  grace: boolean
}

// Infer a second line only from actual sustained overlap. If three independent
// durations coexist, suppress speculative voice rests rather than inventing one.
function assignVoices(events: Attack[]) {
  const live: Attack[] = []
  let double = false
  const pitch = (a: Attack) => (a.notes[0].pitch + a.notes.at(-1)!.pitch) / 2
  for (const a of events) {
    if (a.grace) continue
    for (let i = live.length - 1; i >= 0; i--) {
      if (live[i].beat + live[i].duration <= a.beat + 0.14) live.splice(i, 1)
    }
    if (live.length > 1) return false
    const prev = live[0]
    if (prev) {
      if (!prev.voice) prev.voice = pitch(prev) >= pitch(a) ? 1 : 2
      a.voice = prev.voice === 1 ? 2 : 1
      double = true
    }
    live.push(a)
  }
  if (!double) return false
  // Extend an established line over unaccompanied attacks in the same bar.
  let last = events.find((a) => a.voice)!
  for (const a of events) {
    if (a.grace) continue
    if (a.voice) last = a
    else a.voice = last.voice
  }
  return true
}

function planStaff(bar: Bar, notes: Note[], upper: boolean, last: boolean): PracticeStaff {
  const chords: Chord[] = [],
    rests: Rest[] = []
  const raw = notes.map((note) => {
    const held = note.at < bar.start
    const grace = !held && !heldAcross(note, bar.end) && note.length < 0.06
    const offset = Math.max(0, note.beat - bar.beat)
    const rounded = grace ? offset : snap(offset)
    const beat = rounded < bar.beats ? rounded : offset
    const length = Math.min(note.beat + note.length - bar.beat, bar.beats) - beat
    return { note, beat, length, grace }
  })
  const events: Attack[] = []
  for (let i = 0; i < raw.length;) {
    const { beat } = raw[i]
    let j = i + 1
    while (j < raw.length && near(raw[j].beat, beat)) j++
    const spacing = (raw[j]?.beat ?? bar.beats) - beat
    const simultaneous: Attack[] = []
    for (const { note, length, grace } of raw.slice(i, j)) {
      const duration = grace ? length : Math.min(bar.beats - beat, writtenLength(length, spacing))
      let attack = simultaneous.find((a) => near(a.duration, duration) && a.grace === grace)
      if (!attack) {
        attack = { beat, duration, grace, notes: [], voice: 0 }
        simultaneous.push(attack)
      }
      attack.notes.push(note)
    }
    events.push(...simultaneous)
    i = j
  }

  const double = assignVoices(events)
  for (const a of events) {
    if (!double) a.voice = 0
    const pieces = !a.grace && a.duration >= 0.75 ? splitDuration(bar, a.beat, a.duration) : [a.duration]
    let beat = a.beat
    for (const [i, duration] of pieces.entries()) {
      const heads = a.notes.map((note) => ({
        note,
        tieIn: i > 0 || heldAcross(note, bar.start),
        tieOut: i + 1 < pieces.length || (!last && heldAcross(note, bar.end)),
      }))
      chords.push({ beat, duration, voice: a.voice, heads, grace: a.grace, triplet: false })
      beat += duration
    }
  }
  chords.sort((a, b) => a.beat - b.beat || a.voice - b.voice)

  const voices: Voice[] = double ? [1, 2] : [0]
  for (const voice of voices) {
    const line = chords.filter((c) => c.voice === voice && !c.grace)
    if (!line.length && near(bar.beats, (4 * bar.top) / bar.bottom)) {
      rests.push({ beat: 0, duration: bar.beats, whole: true, voice })
      continue
    }
    let cursor = 0
    const gap = (end: number) => {
      const length = end - cursor
      // Ignore tiny releases, irregular tuplet gaps and non-metrical rubato.
      if (length < (cursor === 0 ? 0.125 : 0.25) || !aligned(cursor, 0.125) || !aligned(end, 0.125)) return
      let beat = cursor
      for (const duration of splitDuration(bar, beat, length, true)) {
        rests.push({ beat, duration, voice })
        beat += duration
      }
    }
    for (const [i, chord] of line.entries()) {
      if (
        aligned(chord.beat, 1) &&
        line[i + 2] &&
        near(line[i + 1].beat - chord.beat, 1 / 3) &&
        near(line[i + 2].beat - chord.beat, 2 / 3) &&
        line.slice(i, i + 3).every((c) => c.duration > 0.21 && c.duration < 0.49)
      ) {
        chord.triplet = line[i + 1].triplet = line[i + 2].triplet = true
      }
      gap(chord.beat)
      cursor = Math.max(cursor, chord.beat + chord.duration)
    }
    gap(bar.beats)
  }
  return { upper, chords, rests }
}

export function practiceBar(song: Song, index: number) {
  const bar = song.bars[index]
  const upper: Note[] = [],
    lower: Note[] = []
  for (const n of notesInBar(song, bar)) {
    if (n.at < bar.start && !heldAcross(n, bar.start)) continue
    ;(placement(n).upper ? upper : lower).push(n)
  }
  const last = index === song.bars.length - 1
  return [planStaff(bar, upper, true, last), planStaff(bar, lower, false, last)]
}
