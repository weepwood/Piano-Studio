import type { Bar, Note, Song } from '../music/model'
import { keyAlteration, placement } from '../music/notation'
import { practiceBar, type Chord, type Head, type PracticeStaff, type Voice } from '../music/practice'
import { beatGroup, timeInBar } from '../music/rhythm'

export const step = 11
const columnKey = (beat: number) => Math.round(beat * 1e6)
type Column = { beat: number; x: number; at: number; grace: boolean }
type Dot = Head & { x: number; dy: number; sign?: number; at: number; until: number }
type Group = Chord & {
  x: number
  dots: Dot[]
  min: number
  max: number
  up: boolean
  flags: number
  stem: number
  beams: number[]
  joined: boolean
}
type Tie = { d: string; note: Note; kind: 'bar' | 'inside' | 'in' | 'out' }

function columns(song: Song, index: number) {
  const bar = song.bars[index]
  const staffs = practiceBar(song, index)
  const map = new Map<number, Column>()
  const put = (beat: number, at: number, grace: boolean) => {
    const key = columnKey(beat)
    const col = map.get(key)
    if (col) {
      col.at = Math.min(col.at, at)
      col.grace &&= grace
    } else map.set(key, { beat, at, grace, x: 0 })
  }
  for (const staff of staffs) {
    for (const c of staff.chords) {
      const head = c.heads[0]
      put(c.beat, head.tieIn ? timeInBar(song, bar, c.beat) : head.note.at, c.grace)
    }
    for (const r of staff.rests) if (!r.whole) put(r.beat, timeInBar(song, bar, r.beat), false)
  }
  if (!map.size) put(0, bar.start, false)
  const points = [...map.values()].sort((a, b) => a.beat - b.beat)
  const regular = points.filter((p) => !p.grace).length
  const weight = Math.max(regular, 4)
  const minimum = 33 + weight * 23 + (points.length - regular) * 15
  return { index, bar, staffs, points, map, weight, minimum }
}

function beamGroups(groups: Group[], bar: Bar, upper: boolean) {
  const lines = new Map<Voice, Group[]>()
  for (const g of groups) {
    if (g.grace) continue
    if (!lines.has(g.voice)) lines.set(g.voice, [])
    lines.get(g.voice)!.push(g)
  }
  const bucket = (g: Group) =>
    Math.floor((g.beat + 1e-6) / (g.triplet || bar.bottom === 2 ? 1 : beatGroup(bar)))
  for (const line of lines.values()) {
    for (let i = 0; i < line.length;) {
      const first = line[i]
      let j = i + 1
      while (
        first.flags &&
        line[j]?.flags &&
        bucket(first) === bucket(line[j]) &&
        line[j].x - line[j - 1].x < 105 &&
        line[j].x > line[j - 1].x &&
        line[j].beat - line[j - 1].beat <= line[j - 1].duration + 0.09
      )
        j++
      if (j - i > 1) {
        const members = line.slice(i, j)
        const up = first.voice ? first.voice === 1 : upper
        const stem = up
          ? Math.min(-31, ...members.map((g) => g.min - 28))
          : Math.max(31, ...members.map((g) => g.max + 28))
        for (const [k, g] of members.entries()) {
          g.up = up
          g.stem = stem
          g.joined = true
          const prev = members[k - 1],
            next = members[k + 1]
          for (let f = 0; f < g.flags; f++) {
            if (next?.flags > f) g.beams[f] = next.x - g.x
            else if (!(prev?.flags > f)) g.beams[f] = next ? 8 : -8
          }
        }
      }
      i = j
    }
  }
}

function positionStaff(
  song: Song,
  item: ReturnType<typeof columns>,
  staff: PracticeStaff,
  first: number,
  width: number,
) {
  const { bar, map } = item
  const { upper } = staff
  const signs = new Map<number, number>()
  const groups = staff.chords.map((c): Group => {
    const col = map.get(columnKey(c.beat))!
    const x = col.x
    const until = timeInBar(song, bar, c.beat + c.duration)
    const dots: Dot[] = []
    for (const head of c.heads) {
      const { note } = head
      const { acc, row, steps } = placement(note, song.bars[note.bar].fifths)
      const dy = (steps * step) / 2
      const changed = !head.tieIn && (signs.get(row) ?? keyAlteration(row, bar.fifths ?? 0)) !== acc
      if (!head.tieIn) signs.set(row, acc)
      const prev = dots.at(-1)
      const shift = prev && prev.x === x && Math.abs(prev.dy - dy) < 7 ? 11 : 0
      dots.push({
        ...head,
        x: x + shift,
        dy,
        sign: changed ? acc : undefined,
        at: head.tieIn ? col.at : note.at,
        until: head.tieOut ? Math.min(until, bar.end) : Math.max(note.off, note.at + 0.085),
      })
    }
    const min = Math.min(...dots.map((d) => d.dy)),
      max = Math.max(...dots.map((d) => d.dy))
    const up = c.grace || (c.voice ? c.voice === 1 : min + max > 0)
    const flags =
      c.grace || c.triplet
        ? 1
        : c.duration < 0.19
          ? 3
          : c.duration < 0.37
            ? 2
            : c.duration <= 0.76
              ? c.duration === 0.375
                ? 2
                : 1
              : 0
    const stem = c.grace ? min - 21 : up ? min - 32 : max + 32
    return { ...c, x, dots, min, max, flags, stem, up, beams: [], joined: false }
  })
  beamGroups(groups, bar, upper)
  const rests = staff.rests.map((r) => {
    const x = r.whole ? first + width / 2 : map.get(columnKey(r.beat))!.x
    let dy = 0
    if (r.voice) {
      const close = groups.filter((g) => Math.abs(x - g.x) < 19)
      dy =
        r.voice === 1
          ? Math.min(-16.5, ...close.map((g) => g.min - 27.5))
          : Math.max(16.5, ...close.map((g) => g.max + 27.5))
      dy = Math.round(dy / step) * step
    }
    return { ...r, x, dy }
  })
  return { upper, groups, rests }
}

type PositionedStaff = ReturnType<typeof positionStaff>
type Endpoint = { dot: Dot; index: number; side: number }
// A filled pair of quadratic curves tapers at the head. At a row change the
// two halves open towards their own margins, never across the clefs.
function arc(x: number, end: number, dy: number, side: number, kind: Tie['kind']) {
  const depth = side * Math.min(11, 3 + (end - x) * 0.065)
  const y = dy + side * 5.5
  const mid = (x + end) / 2
  const startY = kind === 'in' ? y + depth : y
  const endY = kind === 'out' ? y + depth : y
  return `M${x} ${startY}Q${mid} ${y + 2 * depth} ${end} ${endY}Q${mid} ${y + 2 * depth - side * 3.5} ${x} ${startY}Z`
}

function tiesFor(
  bars: { index: number; staffs: PositionedStaff[] }[],
  upper: boolean,
  left: number,
  right: number,
) {
  const ties: Tie[] = []
  // Note identity matters: a fresh attack of the same pitch is never a tie.
  const pending = new Map<Note, Endpoint>()
  for (const { staffs, index } of bars) {
    for (const group of staffs[upper ? 0 : 1].groups) {
      for (const dot of group.dots) {
        const { note, x, dy } = dot
        const side = group.voice
          ? group.voice === 1
            ? -1
            : 1
          : group.min === group.max
            ? group.up
              ? 1
              : -1
            : dy <= (group.min + group.max) / 2
              ? -1
              : 1
        const prev = pending.get(note)
        if (dot.tieIn) {
          const kind = !prev ? 'in' : prev.index === index ? 'inside' : 'bar'
          const from = prev ? prev.dot.x + 5 : left
          ties.push({ note, kind, d: arc(from, x - 5, dy, prev?.side ?? side, kind) })
          pending.delete(note)
        }
        if (dot.tieOut) pending.set(note, { dot, index, side })
      }
    }
  }
  for (const [note, { dot, side }] of pending)
    ties.push({ note, kind: 'out', d: arc(dot.x + 5, right, dot.dy, side, 'out') })
  return ties
}

export function layoutScore(song: Song, start: number, end: number, width: number) {
  const items = Array.from({ length: end - start }, (_, i) => columns(song, start + i))
  const fifths = items[0].bar.fifths ?? 0
  const signSpace = Math.abs(fifths) * 11
  const margin = 100 + signSpace
  const minimum = margin + 12 + items.reduce((sum, item) => sum + item.minimum, 0)
  const w = Math.max(405, width, minimum)
  const surplus = (w - minimum) / items.reduce((sum, item) => sum + item.weight, 0)
  let left = margin
  const bars = items.map((item) => {
    const { bar, index, points, minimum, weight } = item
    const first = left,
      span = minimum + weight * surplus
    left += span
    // First lay out the metric columns as if ornaments were absent. Fit the
    // small heads immediately before their principal note, borrowing space
    // only when the existing gap cannot contain the ornament.
    const count = points.filter((p) => !p.grace).length
    const extra = span - 33 - count * 23
    let nextX = first + 27,
      remaining = minimum - 33 - (weight - count) * 23
    let regular = 0,
      ornaments = 0
    for (const [i, p] of points.entries()) {
      if (p.grace) {
        ornaments++
        continue
      }
      const ideal =
        first + 27 + regular * 23 + extra * ((0.58 * regular) / weight + (0.42 * p.beat) / bar.beats)
      remaining -= ornaments * 15
      p.x = Math.max(nextX + ornaments * 15, Math.min(ideal, first + span - 6 - remaining))
      for (let k = 1; k <= ornaments; k++) points[i - k].x = p.x - k * 15
      nextX = p.x + 23
      remaining -= 23
      regular++
      ornaments = 0
    }
    for (let i = points.length - ornaments; i < points.length; i++, nextX += 15) points[i].x = nextX
    const staffs = item.staffs.map((s) => positionStaff(song, item, s, first, span))
    return { bar, index, first, span, points, staffs }
  })
  const bounds = [true, false].map((upper) => {
    let min = -35,
      max = 35
    for (const b of bars) {
      const staff = b.staffs[upper ? 0 : 1]
      for (const g of staff.groups) {
        min = Math.min(min, g.min - 18, g.duration < 3.6 ? g.stem - (g.triplet ? 18 : 4) : 0)
        max = Math.max(max, g.max + 18, g.duration < 3.6 ? g.stem + (g.triplet ? 18 : 4) : 0)
      }
      for (const r of staff.rests) {
        min = Math.min(min, r.dy - 20)
        max = Math.max(max, r.dy + 24)
      }
    }
    return { min, max, ties: tiesFor(bars, upper, margin, w - 14) }
  })
  const top = 12 - bounds[0].min
  const bot = top + bounds[0].max + 18 - bounds[1].min
  const height = bot + bounds[1].max + 12
  return { bars, w, height, top, bot, signSpace, fifths, bounds }
}
export type ScoreLayout = ReturnType<typeof layoutScore>
