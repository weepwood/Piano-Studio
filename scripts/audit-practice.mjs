// NODE_ENV=production node --import tsx scripts/audit-practice.mjs
// Exercise every performed measure. Render a 920px row once per distinct window.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { library } from '../src/library/index.ts'
import { harmonySegments, currentSegment } from '../src/music/harmony.ts'
import { midi } from '../src/music/midi.ts'
import { staffWindow } from '../src/music/notation.ts'
import { prelude } from '../src/music/prelude.ts'
import { Score } from '../src/ui/Score.tsx'
import { layoutScore } from '../src/ui/scoreLayout.ts'

const totals = {
  songs: 0,
  bars: 0,
  attacks: 0,
  rows: 0,
  heldKeys: 0,
  heldSongs: 0,
  crossLinks: 0,
  incomingBars: 0,
  outgoingBars: 0,
  crossBars: 0,
  insideLinks: 0,
  insideBars: 0,
  tiedBars: 0,
  heldStaffsWithoutAttack: 0,
  doubleStaffs: 0,
  graceHeads: 0,
  multiSongs: 0,
  multiBars: 0,
  segments: [0, 0, 0, 0],
  inferred: 0,
  errors: 0,
}
const issues = []
const examples = {}
const samples = {
  moon: [3, 35, 36, 37],
  'b14-3': [241, 242, 243, 244],
  gymno: [10, 11, 12],
  'sixth-raindrop': [55, 56, 57, 58, 59, 60, 61, 62],
  931: [1, 2],
  846: [1, 2, 3, 4],
  canon: [1, 2, 3, 4],
  1777: [94, 95],
}
for (const e of library) {
  const id = e.id
  const song =
    id === '846'
      ? prelude()
      : midi(readFileSync('public/scores/' + id + '.mid'), e.title, {
          hands: e.hands.split('').map((h) => (h === 'r' ? 'right' : 'left')),
          pickup: e.pickup,
        })
  const check = (ok, i, what) => {
    if (ok) return
    totals.errors++
    if (issues.length < 20) issues.push([id, i + 1, what])
  }
  totals.songs++
  const held = song.notes.filter((n) => n.off > song.bars[n.bar].end + 0.035)
  totals.heldSongs += +(held.length > 0)
  totals.heldKeys += held.length
  // Independent baseline: count one link per pressed note per crossed
  // boundary, even when a single key is held across several measures.
  let expected = 0,
    actual = 0
  for (const n of held) {
    for (let i = n.bar + 1; i < song.bars.length && n.off > song.bars[i].start + 0.035; i++) expected++
  }
  const pending = new Set()
  let multi = false
  let attacks = 0
  for (let start = 0; start < song.bars.length;) {
    const { end } = staffWindow(song.bars, start, 920)
    const row = layoutScore(song, start, end, 920)
    const svg = renderToStaticMarkup(
      createElement(Score, {
        song,
        time: song.bars[start].start,
        playing: true,
        muted: new Set(),
        jump() {},
      }),
    )
    totals.rows++
    check(!/NaN|Infinity|undefined/.test(svg), start, 'non-finite SVG')
    check((svg.match(/data-measure=/g) || []).length === end - start, start, 'measure count')
    const arcs = row.bounds.flatMap((b) => b.ties)
    check(arcs.length === (svg.match(/data-tie=/g) || []).length, start, 'tie paths')
    let continued = 0
    for (const { bar, index, staffs, points } of row.bars) {
      totals.bars++
      check(
        points.every((p, i) => !i || (p.at >= points[i - 1].at - 1e-6 && p.x > points[i - 1].x)),
        index,
        'cursor order',
      )
      const next = new Set()
      let incoming = 0,
        inside = 0
      for (const { groups, rests } of staffs) {
        let initial = 0,
          carries = 0
        const inner = new Set()
        for (const g of groups) {
          check(g.duration > 0 && g.beat >= 0 && g.beat < bar.beats, index, 'length')
          for (const d of g.dots) {
            if (g.grace) totals.graceHeads++
            if (!d.tieIn) {
              initial++
              continue
            }
            continued++
            if (g.beat === 0 && d.note.bar < index) {
              check(pending.delete(d.note) && d.note.off > bar.start + 0.035, index, 'unpaired carry')
              carries++
            } else {
              check(inner.has(d.note), index, 'unpaired inner tie')
              inside++
            }
          }
          for (const d of g.dots)
            if (d.tieOut) {
              if (d.note.off > bar.end + 0.035) next.add(d.note)
              inner.add(d.note)
            }
        }
        if (!initial && carries) totals.heldStaffsWithoutAttack++
        if (groups.some((g) => g.voice)) totals.doubleStaffs++
        check(!groups.some((g) => !g.grace) || !rests.some((r) => r.whole), index, 'false whole rest')
        incoming += carries
        attacks += initial
      }
      check(!pending.size, index, 'missing carry')
      pending.clear()
      for (const note of next) pending.add(note)
      actual += incoming
      totals.crossLinks += incoming
      totals.incomingBars += +(incoming > 0)
      totals.outgoingBars += +(next.size > 0)
      totals.crossBars += +(incoming + next.size > 0)
      totals.insideLinks += inside
      totals.insideBars += +(inside > 0)
      totals.tiedBars += +(incoming + next.size + inside > 0)

      const sequence = harmonySegments(song, index)
      totals.segments[sequence.length - 1]++
      if (sequence.length > 1) {
        totals.multiBars++
        multi = true
      }
      if (sequence.some((s) => s.inferred)) totals.inferred++
      let beat = 0,
        time = bar.start
      check(sequence.length >= 1 && sequence.length <= 4, index, 'segment count')
      for (const h of sequence) {
        check(
          h.start === time &&
            Math.abs(h.startBeat - beat) < 1e-6 &&
            h.end > time &&
            h.endBeat > beat &&
            (sequence.length === 1 || h.name) &&
            currentSegment(sequence, h.start) === h,
          index,
          'segment bounds',
        )
        beat = h.endBeat
        time = h.end
      }
      check(time === bar.end && Math.abs(beat - bar.beats) < 1e-6, index, 'bar coverage')
      if (samples[id]?.includes(index + 1))
        examples[id + '/' + (index + 1)] = {
          incoming,
          outgoing: next.size,
          inside,
          harmony: sequence.map((h) => h.name ?? '待辨').join(' → '),
        }
    }
    check(
      continued === arcs.filter((a) => a.kind !== 'out').length &&
        continued === (svg.match(/data-continuation=/g) || []).length,
      start,
      'tie-head balance',
    )
    start = end
  }
  check(expected === actual, 0, 'cross-bar count')
  totals.multiSongs += +multi
  totals.attacks += attacks
  check(!pending.size && attacks === song.notes.length, song.bars.length - 1, 'attack count or hanging tie')
}
console.log(JSON.stringify({ totals, issues, examples }, null, 2))
if (totals.errors) process.exitCode = 1
