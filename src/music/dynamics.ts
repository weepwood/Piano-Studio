import { clamp, type Song } from './model'
// Only uniform-velocity catalogue editions qualify. This is a playback
// interpretation, with no change to the MIDI data, timing or score notation.
export function shapeDynamics(song: Song) {
  const notes = song.notes
  if (!song.id || song.file || !notes.length || !notes.every((n) => n.velocity === notes[0].velocity))
    return
  const levels = new Uint8Array(notes.length)
  for (let i = 0; i < notes.length;) {
    let end = i + 1
    while (end < notes.length && Math.abs(notes[end].at - notes[i].at) < 0.006) end++
    const n = notes[i],
      bar = song.bars[n.bar],
      beat = n.beat - bar.beat
    const pulse = bar.bottom === 8 && bar.top % 3 === 0 ? 1.5 : 4 / bar.bottom
    const accent = beat < 0.01 ? 7 : Math.abs(beat / pulse - Math.round(beat / pulse)) < 0.02 ? 3 : -2
    const phrase = ((n.bar + beat / bar.beats) % 4) / 4
    const arc = 10 * Math.sin(phrase * Math.PI) + 4 * Math.sin((n.bar + beat / bar.beats) * 0.85)
    const base = 60 + arc + accent - Math.min(9, (end - i - 1) * 2)
    for (let j = i; j < end; j++) {
      const note = notes[j]
      const melody = note.hand === 'right' ? (j === end - 1 ? 11 : 3) : -10
      const weight = Math.min(4, note.length * 2) + (note.pitch < 43 ? 2 : 0)
      levels[j] = clamp(Math.round(base + melody + weight), 38, 101)
    }
    i = end
  }
  return levels
}
