// Run from the repository root with node --import tsx scripts/audit-accuracy.mjs.
// Prints JSON to stdout. No network, asset rewriting, audio output or browser required.
import { readFileSync } from 'node:fs'
import { library } from '../src/library/index.ts'
import { midi } from '../src/music/midi.ts'
import { prelude } from '../src/music/prelude.ts'
import { harmonySegments } from '../src/music/harmony.ts'
import { shapeDynamics } from '../src/music/dynamics.ts'
import { placement, staffWindow, staffContinues } from '../src/music/notation.ts'
import { pageFor } from '../src/library/series.ts'
import { Transport } from '../src/audio/transport.ts'
import { decodeScore } from './audit-midi.mjs'
const read = (p) => readFileSync(p)
const summary = {},
  results = [],
  samples = {},
  runs = {}
const add = (key, value = 1) => (summary[key] = (summary[key] || 0) + value)
const maximum = (key, value) => (summary[key] = Math.max(summary[key] || 0, value))
const median = (a) => a.sort((a, b) => a - b)[a.length >> 1]
const diff = (a, b) => Math.abs(a - b) > 1e-7
const readSong = (e, b) =>
  e.id === '846'
    ? prelude()
    : midi(b, e.title, {
        hands: e.hands.split('').map((h) => (h === 'r' ? 'right' : 'left')),
        pickup: e.pickup,
      })
const sameMeter = (a, b) => a.top === b.top && a.bottom === b.bottom
const probes = [
  '846',
  '931',
  'moon',
  'sixth-raindrop',
  '1590',
  '471',
  '38',
  '39',
  '2035',
  '1777',
  'canon',
  'zizhu',
  'amazing',
  'halfbeat',
  '441',
  '1679',
  'sakura',
  'jingle',
  '1959',
  '1994',
  '1687',
  '898',
  '1647',
  '1171',
  'b14-2',
  'b14-3',
  '2080',
  '354',
  '1023',
  '1888',
  'k331-1',
  '804',
]
const pitchName = (n) => 'C C# D D# E F F# G G# A A# B'.split(' ')[n % 12]
function compare(s, ref, e, r) {
  const { notes, ppq, stats, times, tracks, meters, keys, tempos, printed } = ref
  Object.assign(r, stats, { tracks, ppq, printed: printed.length })
  for (const [k, v] of Object.entries(stats)) add(k, v)
  add('smfNotes', notes.length)
  add('countDiff', Math.abs(notes.length - s.notes.length))
  add('trackCountDiff', Number(tracks.length !== e.hands.length))
  const quarter = (tick) => tick / ppq
  const notatedEnd = notes.reduce((n, a) => Math.max(n, a.end || 0), printed.length ? ref.last : 0)
  const ticks = s.bars.map((b) => Math.round(b.beat * ppq))
  r.orphanBars = [...new Set(ref.orphanTicks.map((t) => ticks.findLastIndex((k) => k <= t) + 1))]
  const mapChanges = (map) => [...map.keys()]
  const sig = mapChanges(meters),
    ks = mapChanges(keys)
  let si = 0,
    ki = 0
  for (const [j, b] of s.bars.entries()) {
    const t = ticks[j]
    while (sig[si + 1] <= t) si++
    while (ks[ki + 1] <= t) ki++
    const [top, bottom] = meters.get(sig[si])
    const nominal = j === 0 && e.pickup ? e.pickup : (top * 4) / bottom
    const end = printed.length
      ? (printed[j + 1]?.[0] ?? notatedEnd)
      : Math.min(t + nominal * ppq, sig[si + 1] ?? Infinity, notatedEnd)
    add('meterDiff', Number(b.top !== top || b.bottom !== bottom))
    add('keyDiff', Number(b.fifths !== keys.get(ks[ki])))
    add('barEndDiff', Number(diff((b.beat + b.beats) * ppq, end)))
    if (printed.length) add('printedDiff', Number(t !== printed[j]?.[0] || b.printed !== printed[j]?.[1]))
  }
  add('tempoCountDiff', Math.abs(s.tempo.length - tempos.size))
  for (const [[tick, us], i] of Array.from(tempos, (m, i) => [m, i])) {
    const seg = s.tempo[i]
    add('tempoDiff', Number(!seg || diff(seg.bpm, 60000000 / us) || diff(seg.time, times.get(tick))))
  }
  r.innerKeys = ks
    .filter((t) => !ticks.includes(t))
    .map((t) => s.bars.findLastIndex((b) => b.beat <= t / ppq) + 1)
  r.tempoChanges = tempos.size - 1
  r.meterChanges = sig.length - 1
  r.repeats = printed.filter(([, v], i) => i && v <= printed[i - 1][1]).length
  r.pedalNotes = 0
  r.short = 0
  r.zeroLength = 0
  r.noteDiffs = 0
  let bi = 0
  for (const [i, n] of notes.entries()) {
    const p = s.notes[i]
    if (!p || n.off == null) continue
    while (ticks[bi + 1] <= n.tick) bi++
    for (const [k, v] of Object.entries({
      beat: quarter(n.tick),
      length: quarter(n.off - n.tick),
      pitch: n.pitch,
      velocity: n.velocity,
      track: n.track,
      bar: bi,
    })) {
      if (diff(p[k], v)) {
        add(k + 'Diff')
        r.noteDiffs++
      }
    }
    const at = times.get(n.tick),
      off = times.get(n.off),
      end = times.get(n.end)
    const short = off - at < 0.018 - 1e-7
    r.short += +short
    r.zeroLength += +(n.tick === n.off)
    r.pedalNotes += +(n.end > n.off)
    maximum('maxStartSec', Math.abs(at - p.at))
    maximum('maxOffSec', Math.abs(off - p.off))
    maximum('maxPlayEndSec', Math.abs(Math.max(at + 0.018, end) - p.end))
    add('offAfterFloorDiff', Number(diff(Math.max(at + 0.018, off), p.off)))
    add('endAfterFloorDiff', Number(diff(Math.max(at + 0.018, end), p.end)))
  }
  add('pedalNotes', r.pedalNotes)
  add('short', r.short)
  add('zeroLength', r.zeroLength)
}
function details(s, r) {
  const pitches = (hand) => s.notes.filter((n) => n.hand === hand).map((n) => n.pitch)
  const l = pitches('left'),
    h = pitches('right')
  Object.assign(r, {
    left: l.length,
    right: h.length,
    ml: median(l),
    mr: median(h),
    bpm: +s.tempo[0].bpm.toFixed(3),
    fifths: s.bars[0].fifths,
    meter: s.bars[0].top + '/' + s.bars[0].bottom,
    uniform: !!shapeDynamics(s),
    compound: s.bars.filter((b) => b.bottom === 8 && b.top % 3 === 0 && b.top >= 6).length,
  })
  const marks = new Set(),
    dup = new Map()
  r.sameTime = 0
  r.both = 0
  r.cross = 0
  r.tuplet = 0
  r.mixedRows = []
  r.keyRows = []
  r.restBars = 0
  r.heldStaff = []
  r.pageTurns = []
  for (const n of s.notes) {
    const k = n.beat + ':' + n.pitch
    if (dup.has(k)) {
      r.sameTime++
      if (dup.get(k) !== n.hand) r.both++
    }
    dup.set(k, n.hand)
    const b = s.bars[n.bar]
    if (n.beat + n.length > b.beat + b.beats + 1e-6) r.cross++
    if (Math.abs(n.beat * 3 - Math.round(n.beat * 3)) < 1e-6 && Math.abs(n.beat - Math.round(n.beat)) > 1e-6)
      r.tuplet++
    marks.add(n.bar + ':' + n.hand)
    const { acc, row } = placement(n, b.fifths || 0)
    add(
      'staffPitchDiff',
      Number((Math.floor(row / 7) + 1) * 12 + [0, 2, 4, 5, 7, 9, 11][row % 7] + acc !== n.pitch),
    )
  }
  for (const [i, b] of s.bars.entries()) {
    if (!marks.has(i + ':left') || !marks.has(i + ':right')) r.restBars++
    if (i % 3 && !sameMeter(b, s.bars[i - (i % 3)])) r.mixedRows.push(i + 1)
    if (i % 3 && b.fifths !== s.bars[i - (i % 3)].fifths) r.keyRows.push(i + 1)
    for (const hand of ['left', 'right'])
      if (!marks.has(i + ':' + hand) && staffContinues(s, b, hand === 'right')) r.heldStaff.push(i + 1)
    for (const width of [460, 700, 920]) {
      const { start, end } = staffWindow(s.bars, i, width)
      add('staffWindows')
      if (
        start > i ||
        end <= i ||
        s.bars.slice(start, end).some((c) => c.fifths !== b.fifths || !sameMeter(c, b))
      )
        add('staffWindowErrors')
    }
    const page = pageFor(s.id, b.printed)
    if (page && page !== r.pageTurns.at(-1)?.[1]) r.pageTurns.push([i + 1, page, b.printed])
  }
  r.density = 0
  for (let a = 0, j = 0; j < s.notes.length; j++) {
    while (s.notes[j].at - s.notes[a].at >= 4.4) a++
    r.density = Math.max(r.density, j - a + 1)
  }
  if (probes.includes(s.id)) {
    const indices = Array.from({ length: Math.min(s.bars.length, 9) }, (_, i) => i)
    if (s.id === 'sixth-raindrop') indices.push(54, 55, 56, 57, 58, 59, 60, 61)
    samples[s.id] = indices.map((i) => {
      const b = s.bars[i],
        ns = s.notes.filter((n) => n.at < b.end - 1e-6 && n.off > b.start + 1e-6)
      const pc = [...new Set(ns.sort((a, b) => a.pitch - b.pitch).map((n) => pitchName(n.pitch)))].join(' ')
      const segments = harmonySegments(s, i)
      const sequence = (get) => segments.map((h) => get(h) || '-').join(' → ')
      return [
        i + 1,
        pc,
        sequence((h) => h.name),
        sequence((h) => h.confidence),
        sequence((h) => h.reading?.degree),
        sequence((h) => h.bass),
      ]
    })
  }
}
let tick
globalThis.window = {
  setInterval: (f) => {
    tick = f
    return 0
  },
}
async function simulate(s, mode, speed, hand) {
  const run = (runs[mode] ??= {
    songs: 0,
    expected: 0,
    scheduled: 0,
    diffs: 0,
    badEnd: 0,
    maxMs: 0,
    changedVelocity: 0,
    carry: 0,
    errors: [],
  })
  const a = mode === 'ab' ? s.bars[Math.floor(s.bars.length / 2)].start : 0
  const b =
    mode === 'ab' ? s.bars[Math.min(Math.floor(s.bars.length / 2) + 1, s.bars.length - 1)].end : s.duration
  const looping = mode === 'ab' || mode === 'whole'
  if (b - a < 0.05) return
  const allowed = (n) => !hand || n.hand === hand
  const notes = s.notes.filter((n) => allowed(n) && n.at >= a && n.at < b - 1e-8)
  const cycles = looping ? 2 : 1
  const size = (b - a) / speed
  let j = 0
  const levels = shapeDynamics(s)
  const expectedVel = levels && new Map(s.notes.map((n, i) => [n, levels[i]]))
  const piano = {
    time: 0,
    midi: {},
    enable() {},
    prepare: async () => {},
    stopAuto() {},
    schedule(p, v, when, d, off, cut) {
      if (off > 1e-8) {
        run.carry++
        if (d <= 0 || !Number.isFinite(d)) run.badEnd++
        return
      }
      if (when >= 0.045 + size * cycles - 1e-7) return
      const n = notes[j % notes.length],
        cycle = Math.floor(j / notes.length)
      j++
      if (!n || n.pitch !== p || v !== (expectedVel?.get(n) ?? n.velocity)) {
        run.diffs++
        return
      }
      if (v !== n.velocity) run.changedVelocity++
      const start = 0.045 + cycle * size + (n.at - a) / speed,
        end = 0.045 + cycle * size + (Math.min(n.end, b) - a) / speed
      run.maxMs = Math.max(run.maxMs, 1000 * Math.abs(start - when), 1000 * Math.abs(end - when - d))
      if (!Number.isFinite(d) || d <= 0 || diff(end, when + d)) run.badEnd++
    },
  }
  const t = new Transport(piano, s)
  if (hand) t.select(s.tracks.flatMap((track, i) => (track.hand === hand ? [i] : [])))
  if (looping) t.setLoop(true, mode === 'ab' ? { a, b } : undefined)
  t.setSpeed(speed)
  await t.play()
  for (let k = 1; k <= Math.ceil((size * cycles + 0.08) * 40) && t.running; k++) {
    piano.time = k / 40
    tick()
  }
  if (j !== cycles * notes.length || t.running !== looping) run.errors.push([s.id, j, notes.length * cycles])
  t.pause()
  run.songs++
  run.scheduled += j
  run.expected += notes.length * cycles
}
async function resumeCheck(s) {
  const r = (runs.resume ??= { songs: 0, errors: 0, carry: 0, missingCarry: 0 })
  let calls = []
  const piano = {
    time: 0,
    midi: {},
    enable() {},
    prepare: async () => {},
    stopAuto() {
      calls = []
    },
    schedule(p, v, when, d, offset) {
      calls.push({ p, when, d, offset })
    },
  }
  const t = new Transport(piano, s)
  await t.play()
  piano.time = 0.045 + s.duration * 0.37
  t.pause()
  const pos = t.position
  piano.time += 1
  t.setSpeed(0.75)
  await t.play()
  const expected = s.notes.filter((n) => n.at < pos && n.end > pos + 0.015).reverse()
  const carried = calls.filter((n) => n.offset > 0)
  r.songs++
  r.carry += carried.length
  if (carried.length !== expected.length) r.missingCarry += Math.abs(carried.length - expected.length)
  if (
    diff(pos, t.position) ||
    carried.some(
      ({ p, d, offset }, i) =>
        p !== expected[i]?.pitch ||
        diff(offset, (pos - expected[i].at) / 0.75) ||
        diff(d, (expected[i].end - pos) / 0.75),
    )
  )
    r.errors++
  t.pause()
}
for (const e of library) {
  const b = e.id === '846' ? undefined : read('public/scores/' + e.id + '.mid')
  const now = performance.now()
  const s = readSong(e, b)
  const r = {
    id: e.id,
    title: e.title,
    count: s.notes.length,
    bars: s.bars.length,
    sec: s.duration,
    hands: e.hands,
    pickup: e.pickup,
    parseMs: performance.now() - now,
  }
  s.id = e.id
  if (b) compare(s, decodeScore(b), e, r)
  if (e.rights === 'Original') s.bars.forEach((b, i) => (b.printed = i + 1))
  add('warnings', s.warnings.length)
  details(s, r)
  results.push(r)
  for (const args of [
    ['normal', 1],
    ['fast', 2],
    ['left', 1, 'left'],
    ['right', 1, 'right'],
    ['ab', 1.5],
    ['whole', 2],
  ])
    await simulate(s, ...args)
  await resumeCheck(s)
}
console.log(JSON.stringify({ summary, runs, results, samples }, null, 2))
if (
  Object.entries(summary).some(
    ([k, v]) => v && (/Diff$/.test(k) || k === 'staffWindowErrors' || k === 'missing'),
  ) ||
  results.some((r) => r.noteDiffs) ||
  Object.values(runs).some(
    (r) => r.errors?.length || r.errors > 0 || r.badEnd || r.diffs || r.missingCarry || r.maxMs > 0.001,
  )
)
  process.exitCode = 1
