import { lower, type Bar, type Note, type Song } from './model'
// Staff rows are diatonic: C4 = 28. Each step represents half a line gap.
const names = 'CDEFGAB'
const natural = [0, 2, 4, 5, 7, 9, 11]
const sharps = [3, 0, 4, 1, 5, 2, 6],
  flats = [6, 2, 5, 1, 4, 0, 3]
export function keyAlteration(row: number, fifths: number) {
  const order = fifths > 0 ? sharps : flats
  return order.indexOf(((row % 7) + 7) % 7) < Math.abs(fifths) ? Math.sign(fifths) : 0
}
export function signatureRows(fifths: number, upper: boolean) {
  return (fifths > 0 ? [-4, -1, -5, -2, 1, -3, 0] : [0, -3, 1, -2, 2, -1, 3])
    .slice(0, Math.abs(fifths))
    .map((y) => y + (upper ? 0 : 2))
}
export function placement(n: Pick<Note, 'pitch' | 'hand' | 'spelling'>, fifths = 0) {
  const { pitch, spelling } = n
  const upper = n.hand ? n.hand === 'right' : pitch >= 60
  const octave = Math.floor(pitch / 12) - 1
  let row = 0,
    acc = 0
  if (spelling) {
    row = parseInt(spelling.slice(1)) * 7 + names.indexOf(spelling[0])
    acc = pitch - 12 * (Math.floor(row / 7) + 1) - natural[row % 7]
  } else {
    // Prefer the spelling in the prevailing key, then naturals, then
    // accidentals with the same orientation as the key signature.
    let best = Infinity
    for (let r = octave * 7 - 1; r <= octave * 7 + 7; r++) {
      const delta = pitch - 12 * (Math.floor(r / 7) + 1) - natural[((r % 7) + 7) % 7]
      if (Math.abs(delta) > 1) continue
      const cost =
        keyAlteration(r, fifths) === delta ? 0 : delta === 0 ? 1 : delta === (fifths < 0 ? -1 : 1) ? 2 : 3
      if (cost < best) {
        row = r
        acc = delta
        best = cost
      }
    }
  }
  return { upper, row, acc, steps: (upper ? 34 : 22) - row }
}

// The practice staff has one signature at its left edge. Split a row at
// a change of meter or key so the symbols apply to every visible bar.
export function staffWindow(bars: readonly Bar[], measure: number, width: number) {
  const capacity = width < 560 ? 1 : width < 850 ? 2 : 3
  const base = measure - (measure % capacity)
  const current = bars[measure]
  const same = (bar: Bar) =>
    bar.top === current.top && bar.bottom === current.bottom && (bar.fifths ?? 0) === (current.fifths ?? 0)
  let start = measure
  let end = measure + 1
  while (start > base && same(bars[start - 1])) start--
  while (end < Math.min(base + capacity, bars.length) && same(bars[end])) end++
  return { start, end }
}

export function heldAcross(note: Note, boundary: number) {
  return note.at < boundary && note.off > boundary + 0.035
}

// A silent staff can still contain a key held since the preceding measure.
// Ignore short legato overlaps and pedal-only resonance.
export function staffContinues(song: Song, bar: Bar, upper: boolean) {
  for (let i = lower(song.notes, bar.start, (n) => n.at) - 1; i >= 0; i--) {
    const n = song.notes[i]
    if (n.at < bar.start - song.tail) break
    if (heldAcross(n, bar.start) && placement(n).upper === upper) return true
  }
  return false
}
