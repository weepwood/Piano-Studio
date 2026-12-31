import { lower, type Bar, type Song } from './model'

// Positions within a bar use quarter-note units, just like Note.beat.
// A compound beat (e.g. each half of 6/8) contains three subdivisions.
export function beatGroup({ top, bottom }: Bar) {
  return (4 / bottom) * (bottom >= 8 && top >= 6 && top % 3 === 0 ? 3 : 1)
}

// Synthetic positions (tied heads, rests and chord changes) have no Note.at.
// A linear fraction of the bar would be wrong at an internal tempo change.
export function timeInBar(song: Song, bar: Bar, offset: number) {
  if (offset <= 0) return bar.start
  if (offset >= bar.beats) return bar.end
  const { tempo } = song
  let i = Math.max(0, lower(tempo, bar.start + 1e-8, (s) => s.time) - 1)
  let time = bar.start
  while (tempo[i + 1] && tempo[i + 1].time < bar.end) {
    const next = tempo[i + 1].time
    const span = ((next - time) * tempo[i].bpm) / 60
    if (offset <= span) break
    offset -= span
    time = next
    i++
  }
  return Math.min(bar.end, time + (offset * 60) / tempo[i].bpm)
}

// Include previous attacks still held at the barline, excluding pedal resonance.
export function notesInBar(song: Song, bar: Bar) {
  const from = lower(song.notes, bar.start - song.tail - 1e-7, (n) => n.at)
  const to = lower(song.notes, bar.end - 1e-7, (n) => n.at)
  return song.notes.slice(from, to).filter((n) => n.off > bar.start)
}
