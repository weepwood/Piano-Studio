import { useLayoutEffect, useMemo, useRef, useState, Fragment } from 'react'
import { barAt, lower, type Note, type Song } from '../music/model'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import '@vexflow-fonts/bravura/index.css'
import { keyAlteration, placement, signatureRows, staffContinues, staffWindow } from '../music/notation'
const step = 11
function bracketRows(s: Song, index: number) {
  const i = lower(s.notes, index, (n) => n.bar),
    j = lower(s.notes, index + 1, (n) => n.bar)
  const groups: { at: number; beat: number; notes: Note[] }[] = []
  for (const n of s.notes.slice(i, j)) {
    let g = groups.at(-1)
    if (!g || n.at - g.at > 0.005) {
      g = { at: n.at, beat: n.beat, notes: [] }
      groups.push(g)
    }
    g.notes.push(n)
  }
  return groups
}
const meter = (num: number) =>
  String(num)
    .split('')
    .map((n) => String.fromCharCode(0xe080 + Number(n)))
    .join('')
function layout(s: Song, start: number, end: number, width: number) {
  const bs = s.bars.slice(start, end)
  const items = bs.map((b, i) => ({ groups: bracketRows(s, start + i), b, index: start + i }))
  const sections = items.reduce((v, g) => v + Math.max(g.groups.length, 4), 0)
  const fifths = bs[0].fifths ?? 0
  const signSpace = Math.abs(fifths) * 11
  const maxW = Math.max(405, width, 110 + signSpace + sections * (width < 550 ? 19 : 22))
  let left = 100 + signSpace,
    top = 48,
    bot = 130
  let min = 0,
    extra = 0,
    middle = 0,
    high = 0
  const bars = items.map((g) => {
    const w = ((maxW - 112 - signSpace) * Math.max(g.groups.length, 4)) / sections
    const first = left
    left += w
    const notes = g.groups.map(({ beat, notes, at }, k) => {
      const ratio = (beat - g.b.beat) / g.b.beats
      const x = first + 21 + (w - 30) * ((0.58 * k) / g.groups.length + 0.42 * ratio)
      const dots = notes.map((n) => {
        const { upper, acc, steps, row } = placement(n, fifths),
          dy = (steps * step) / 2
        if (upper) {
          min = Math.min(min, dy)
          middle = Math.max(middle, dy - 22)
        } else {
          high = Math.max(high, -dy - 22)
          extra = Math.max(extra, dy)
        }
        return { upper, acc, dy, row, n }
      })
      return { at, x, dots, beat: beat - g.b.beat }
    })
    return { ...g, first, w, notes }
  })
  top += Math.max(0, -min - 5)
  bot = top + 94 + Math.max(0, high + middle - 13)
  const height = bot + Math.max(18, extra) + 42
  return { bars, start, w: maxW, height, top, bot, signSpace, fifths }
}
function glyph(n: number) {
  return String.fromCharCode(n)
}
export function Score({
  song,
  time,
  playing,
  muted,
  jump,
}: {
  song: Song
  time: number
  playing: boolean
  muted: Set<number>
  jump: (t: number) => void
}) {
  const box = useRef<HTMLDivElement>(null),
    [width, setWidth] = useState(920)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  const measure = barAt(song, time)
  const { start, end } = staffWindow(song.bars, measure, width)
  const view = useMemo(() => layout(song, start, end, width), [song, start, end, width])
  const { w, height, top, bot, bars, fifths, signSpace } = view,
    now = bars[measure - view.start]
  const cols = bars.flatMap((b) => b.notes)
  const point = cols[Math.max(0, lower(cols, time + 0.001, (g) => g.at) - 1)]
  const scale = width < 580 ? Math.max(1, w / (width * 1.65)) : 1
  const next = (delta: number) => {
    const dest = song.bars[measure + delta]
    if (dest) jump(dest.start)
  }
  useLayoutEffect(() => {
    const node = box.current
    if (!node || !point) return
    if (node.scrollWidth > node.clientWidth)
      node.scrollLeft = Math.max(0, (point.x / w) * node.scrollWidth - node.clientWidth * 0.42)
  }, [point?.x, view, w])
  return (
    <div className="staffrow">
      <button aria-label="上一小节" disabled={measure === 0} onClick={() => next(-1)}>
        <ChevronLeft />
      </button>
      <div className="notation" ref={box}>
        <svg
          width={scale * 100 + '%'}
          height="100%"
          viewBox={'0 0 ' + w + ' ' + height}
          aria-label="按演奏事件排版的双谱表练习谱"
          role="group"
          className="staff"
          onClick={(e) => {
            const transform = e.currentTarget.getScreenCTM()?.inverse()
            if (!transform) return
            const x = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform).x
            const b = bars.find((b) => x >= b.first && x <= b.first + b.w)
            if (b) {
              const nearest = b.notes.reduce(
                (a, z) => (Math.abs(z.x - x) < Math.abs(a.x - x) ? z : a),
                b.notes[0],
              )
              jump(nearest?.at ?? b.b.start)
            }
          }}
        >
          <rect x={now.first} width={now.w} y="6" height={height - 12} rx="5" fill="#d6b36d" opacity=".16" />
          {[top, bot].map((center, i) => (
            <g key={i}>
              {[-2, -1, 0, 1, 2].map((offset) => (
                <line
                  key={offset}
                  x1="24"
                  x2={w - 12}
                  y1={center + step * offset}
                  y2={center + step * offset}
                  stroke="#615c50"
                  strokeWidth=".95"
                />
              ))}
              <text x="30" y={center + (i ? -11 : 11)}>
                {glyph(i ? 0xe062 : 0xe050)}
              </text>
              {signatureRows(fifths, i === 0).map((y, j) => (
                <text key={'k' + j} x={66 + j * 11} y={center + (y * step) / 2}>
                  {glyph(fifths < 0 ? 0xe260 : 0xe262)}
                </text>
              ))}
              <text x={79 + signSpace} textAnchor="middle" y={center - 11}>
                {meter(bars[0].b.top)}
              </text>
              <text x={79 + signSpace} textAnchor="middle" y={center + 11}>
                {meter(bars[0].b.bottom)}
              </text>
            </g>
          ))}
          <path
            d={`M23 ${top - 22} V${bot + 22} M19 ${top - 22} C-3 ${top + 1},34 ${(top + bot) / 2 - 14},9 ${(top + bot) / 2} C34 ${(top + bot) / 2 + 14},-3 ${bot - 1},19 ${bot + 22}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.7"
          />
          {bars.map(({ notes, first, w: span, b, index }) => (
            <Fragment key={index}>
              <line
                x1={first + span}
                x2={first + span}
                y1={top - 22}
                y2={bot + 22}
                stroke="currentColor"
                strokeWidth="1.35"
              />
              {[true, false].map((upper) => {
                const center = upper ? top : bot
                const group = notes
                  .map((g) => ({ ...g, dots: g.dots.filter((n) => n.upper === upper) }))
                  .filter((g) => g.dots.length)
                if (!group.length && staffContinues(song, b, upper))
                  return (
                    <text
                      key={center}
                      x={first + span / 2}
                      y={center - 26}
                      textAnchor="middle"
                      style={{ font: '12px sans-serif' }}
                    >
                      上小节延音
                    </text>
                  )
                if (!group.length)
                  return (
                    <text key={center} x={first + span / 2 - 6} y={center - 11}>
                      {glyph(0xe4e3)}
                    </text>
                  )
                // Group evenly spaced eighth-note triplets by actual attack time.
                // Separate from note-off lengths, which include articulation.
                const triplets = new Set<number>()
                for (let j = 0; j < group.length - 2; j++) {
                  const from = group[j].beat
                  if (Math.abs(from - Math.round(from)) > 0.006) continue
                  if (
                    Math.abs(group[j + 1].beat - from - 1 / 3) < 0.006 &&
                    Math.abs(group[j + 2].beat - from - 2 / 3) < 0.006 &&
                    group
                      .slice(j, j + 3)
                      .every((v) => v.dots.some((o) => o.n.length > 0.21 && o.n.length < 0.49))
                  ) {
                    triplets.add(j)
                    triplets.add(j + 1)
                    triplets.add(j + 2)
                  }
                }
                const signs = new Map<number, number>()
                return (
                  <g key={center}>
                    {group.map((g, i) => {
                      const { x, at, dots } = g
                      const longest = Math.max(...dots.map((o) => o.n.length)),
                        duration = Math.min(...dots.map((o) => o.n.length))
                      const min = Math.min(...dots.map((o) => o.dy)),
                        max = Math.max(...dots.map((o) => o.dy))
                      const flags = (d: number) =>
                        triplets.has(i) ? 1 : d < 0.19 ? 3 : d < 0.37 ? 2 : d < 0.7 ? 1 : 0
                      const beam = flags(duration)
                      const peer = (di: number) => {
                        const other = group[i + di]
                        if (!beam || !other || Math.abs(other.x - x) > 98) return
                        const spacing = b.bottom === 8 && b.top % 3 === 0 ? 1.5 : 1
                        if (
                          Math.floor(other.beat / spacing + 0.0001) !== Math.floor(g.beat / spacing + 0.0001)
                        )
                          return
                        return flags(Math.min(...other.dots.map((n) => n.n.length))) ? other : undefined
                      }
                      const prev = peer(-1),
                        next = peer(1),
                        joined = !!(prev || next)
                      const up = joined ? upper : min + max > 0,
                        dir = up ? -1 : 1,
                        sx = x + (up ? 5.6 : -5.6)
                      const stemY = joined
                        ? upper
                          ? Math.min(-36, ...group.map((v) => Math.min(...v.dots.map((d) => d.dy)) - 26))
                          : Math.max(36, ...group.map((v) => Math.max(...v.dots.map((d) => d.dy)) + 26))
                        : (up ? min : max) + dir * 31
                      const ledger: number[] = []
                      for (let y = -33; y >= min - 1; y -= 11) ledger.push(y)
                      for (let y = 33; y <= max + 1; y += 11) ledger.push(y)
                      return (
                        <g key={i} transform={'translate(0,' + center + ')'}>
                          {triplets.has(i) && Math.abs(g.beat - Math.floor(g.beat) - 1 / 3) < 0.006 && (
                            <text className="tuplet" x={sx} y={stemY + (up ? -4 : 14)} textAnchor="middle">
                              3
                            </text>
                          )}
                          {ledger.map((y) => (
                            <path
                              key={y}
                              d={'M' + (x - 10) + ' ' + y + 'h20'}
                              stroke="currentColor"
                              strokeWidth="1.1"
                            />
                          ))}
                          {duration < 3.6 && (
                            <line
                              x1={sx}
                              x2={sx}
                              y1={up ? max : min}
                              y2={stemY}
                              stroke="currentColor"
                              strokeWidth="1.45"
                            />
                          )}
                          {beam > 0 && !joined && (
                            <text x={sx} y={stemY}>
                              {glyph(0xe240 + (beam - 1) * 2 + (up ? 0 : 1))}
                            </text>
                          )}
                          {joined &&
                            Array.from({ length: beam }, (_, j) => {
                              const other = next || prev!,
                                a = Math.min(...other.dots.map((n) => n.n.length)),
                                delta = other.x - x
                              if (!next && j < flags(a)) return null
                              let len = flags(a) > j ? delta : Math.sign(delta) * 8
                              if (
                                flags(a) <= j &&
                                prev &&
                                flags(Math.min(...prev.dots.map((n) => n.n.length))) > j
                              )
                                return null
                              return (
                                <path
                                  key={j}
                                  stroke="currentColor"
                                  strokeWidth="4"
                                  d={'M' + sx + ' ' + (stemY - dir * (j * 6 + 1)) + 'h' + len}
                                />
                              )
                            })}
                          {dots.map(({ dy, row, acc, n }, k) => {
                            const changed = (signs.get(row) ?? keyAlteration(row, fifths)) !== acc
                            signs.set(row, acc)
                            const active = playing && time >= at - 0.001 && time < Math.max(n.off, at + 0.085)
                            const shift = k && Math.abs(dots[k - 1].dy - dy) < 7 ? 8 : 0
                            return (
                              <g
                                key={'d' + k}
                                opacity={muted.has(n.track) ? 0.32 : 1}
                                fill={active ? (upper ? '#087363' : '#a55210') : 'currentColor'}
                              >
                                {changed && (
                                  <text x={x - 19} y={dy}>
                                    {glyph(
                                      acc === 1
                                        ? 0xe262
                                        : acc === -1
                                          ? 0xe260
                                          : acc === 2
                                            ? 0xe263
                                            : acc === -2
                                              ? 0xe264
                                              : 0xe261,
                                    )}
                                  </text>
                                )}
                                {active && <circle cx={x} cy={dy} r="10" opacity=".22" />}
                                <text x={x - 6 + shift} y={dy}>
                                  {glyph(n.length >= 3.6 ? 0xe0a2 : n.length >= 1.82 ? 0xe0a3 : 0xe0a4)}
                                </text>
                                {longest === n.length &&
                                  [0.375, 0.75, 1.5, 3].some((v) => Math.abs(n.length - v) < 0.01) && (
                                    <circle cx={x + 10} cy={dy - (dy % 11 === 0 ? 4 : 0)} r="1.9" />
                                  )}
                              </g>
                            )
                          })}
                        </g>
                      )
                    })}
                  </g>
                )
              })}
            </Fragment>
          ))}
          {point && (
            <path d={`M${point.x - 9} 7 V${height - 6}`} stroke="#0e816a" strokeWidth="2.3" opacity=".9" />
          )}
        </svg>
      </div>
      <button aria-label="下一小节" disabled={measure === song.bars.length - 1} onClick={() => next(1)}>
        <ChevronRight />
      </button>
    </div>
  )
}
