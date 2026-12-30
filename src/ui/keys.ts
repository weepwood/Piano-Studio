import { clamp, isWhite, type Song } from '../music/model'
export const whites = Array.from({ length: 88 }, (_, i) => 21 + i).filter(isWhite)
export const whiteIndex = (pitch: number) => whites.indexOf(isWhite(pitch) ? pitch : pitch - 1)
// Black keys are offset slightly, matching the different rear widths of the natural keys.
const shift: Record<number, number> = { 1: -0.074, 3: 0.074, 6: -0.11, 8: 0, 10: 0.11 }
export function keyboardLayout(first: number, count: number) {
  const a = whites[first],
    b = whites[first + count - 1]
  return Array.from({ length: b - a + 1 }, (_, i) => {
    const pitch = a + i,
      white = isWhite(pitch)
    const center = (whiteIndex(pitch) - first + (white ? 0.5 : 1 + shift[pitch % 12])) / count
    const width = (white ? 1 : 0.606) / count
    return { pitch, white, center, left: center - width / 2, width }
  })
}
export type KeyLayout = ReturnType<typeof keyboardLayout>
export function fitSong(song: Song, minimum: number) {
  let lo = 51,
    hi = 0,
    total = 0
  for (const { pitch } of song.notes) {
    const i = whiteIndex(pitch)
    total += i
    lo = Math.min(lo, i)
    hi = Math.max(hi, i + Number(!isWhite(pitch)))
  }
  // Center the busy part of the score while keeping the extremes visible.
  const mid = total / Math.max(1, song.notes.length)
  const extra = minimum >= 20 ? 8 : 2
  const count = Math.min(
    52,
    Math.max(minimum, hi - lo + 3 + Math.min(extra, Math.round(Math.abs(2 * mid - hi - lo)))),
  )
  const first = clamp(Math.round(mid - (count - 1) / 2), hi + 2 - count, lo - 1)
  return { first: clamp(first, 0, 52 - count), count }
}
