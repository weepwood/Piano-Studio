import { Fragment, memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { barAt, lower, type Song } from '../music/model'
import { signatureRows, staffWindow } from '../music/notation'
import { layoutScore, step, type ScoreLayout } from './scoreLayout'

const glyph = String.fromCharCode
const meter = (num: number) =>
  String(num)
    .split('')
    .map((n) => glyph(0xe080 + Number(n)))
    .join('')
const dotted = (d: number) => [0.375, 0.75, 1.5, 3, 6].includes(d)
const headGlyph = (d: number) => glyph(d >= 3.6 ? 0xe0a2 : d >= 1.82 ? 0xe0a3 : 0xe0a4)
const headOffset = (d: number) => (d >= 3.6 ? 9.4 : 6.5)
const small = (x: number, y: number) => `translate(${x} ${y}) scale(.62) translate(${-x} ${-y})`
const restGlyph = (d: number) =>
  glyph(d >= 4 ? 0xe4e3 : d >= 2 ? 0xe4e4 : d >= 1 ? 0xe4e5 : d >= 0.5 ? 0xe4e6 : d >= 0.25 ? 0xe4e7 : 0xe4e8)

type Props = {
  song: Song
  time: number
  playing: boolean
  muted: Set<number>
  jump: (t: number) => void
}

// Keep all engraving (including beams, ties and accidentals) out of playback
// frames. Only the highlighted measure, cursor and active heads move.
const Engraving = memo(function Engraving({ view, muted }: { view: ScoreLayout; muted: Set<number> }) {
  const { w, top, bot, bars, fifths, signSpace, bounds } = view
  return (
    <>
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
            {meter(bars[0].bar.top)}
          </text>
          <text x={79 + signSpace} textAnchor="middle" y={center + 11}>
            {meter(bars[0].bar.bottom)}
          </text>
        </g>
      ))}
      <path
        d={`M23 ${top - 22} V${bot + 22} M19 ${top - 22} C-3 ${top + 1},34 ${(top + bot) / 2 - 14},9 ${(top + bot) / 2} C34 ${(top + bot) / 2 + 14},-3 ${bot - 1},19 ${bot + 22}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.7"
      />
      {bars.map(({ first, span, index, staffs }) => (
        <g key={index} data-measure={index + 1}>
          <line
            x1={first + span}
            x2={first + span}
            y1={top - 22}
            y2={bot + 22}
            stroke="currentColor"
            strokeWidth="1.35"
          />
          {staffs.map(({ upper, rests, groups }) => (
            <g
              key={String(upper)}
              transform={`translate(0,${upper ? top : bot})`}
              data-staff={upper ? 'upper' : 'lower'}
            >
              {rests.map(({ x, dy, duration, whole, voice }, i) => (
                <g key={'r' + i} data-rest={whole ? 'bar' : duration} data-voice={voice}>
                  <text x={x - 6} y={dy - (whole || duration >= 4 ? step : 0)}>
                    {restGlyph(whole ? 4 : duration)}
                  </text>
                  {!whole && dotted(duration) && <circle cx={x + 10} cy={dy - 5.5} r="1.9" />}
                </g>
              ))}
              {groups.map((g, i) => {
                const { x, min, max, stem, up, grace, duration } = g
                const sx = x + (grace ? 3.7 : up ? 5.9 : -5.9)
                const ledger: number[] = []
                for (let y = -33; y >= min - 1; y -= 11) ledger.push(y)
                for (let y = 33; y <= max + 1; y += 11) ledger.push(y)
                return (
                  <g key={i} data-voice={g.voice} data-grace={grace || undefined}>
                    {g.triplet && Math.abs((g.beat % 1) - 1 / 3) < 0.006 && (
                      <text className="tuplet" x={sx} y={stem + (up ? -5 : 15)} textAnchor="middle">
                        3
                      </text>
                    )}
                    {ledger.map((y) => (
                      <path key={y} d={`M${x - 11} ${y}h22`} stroke="currentColor" strokeWidth="1.1" />
                    ))}
                    {duration < 3.6 && (
                      <path d={`M${sx} ${up ? max : min}V${stem}`} stroke="currentColor" strokeWidth="1.45" />
                    )}
                    {g.flags > 0 && !g.joined && (
                      <text x={sx} y={stem} transform={grace ? small(sx, stem) : undefined}>
                        {glyph(0xe240 + (g.flags - 1) * 2 + (up ? 0 : 1))}
                      </text>
                    )}
                    {grace && (
                      <path stroke="currentColor" strokeWidth="1.3" d={`M${sx - 5} ${stem + 15}l11 -8`} />
                    )}
                    {g.beams.map((length, j) => (
                      <path
                        key={'b' + j}
                        stroke="currentColor"
                        strokeWidth="4"
                        d={`M${sx} ${stem + (up ? 1 : -1) * (j * 6 + 1)}h${length}`}
                      />
                    ))}
                    {g.dots.map(({ x: dx, dy, sign, note, tieIn }, k) => (
                      <g
                        key={'d' + k}
                        transform={grace ? small(x, dy) : undefined}
                        opacity={muted.has(note.track) ? 0.32 : undefined}
                      >
                        {sign !== undefined && (
                          <text x={x - 20} y={dy}>
                            {glyph(
                              sign === 1
                                ? 0xe262
                                : sign === -1
                                  ? 0xe260
                                  : sign === 2
                                    ? 0xe263
                                    : sign === -2
                                      ? 0xe264
                                      : 0xe261,
                            )}
                          </text>
                        )}
                        <text x={dx - headOffset(duration)} y={dy} data-continuation={tieIn || undefined}>
                          {headGlyph(duration)}
                        </text>
                        {dotted(duration) && (
                          <circle
                            cx={dx + headOffset(duration) + 4}
                            cy={dy - (dy % 11 === 0 ? 5.5 : 0)}
                            r="1.9"
                          />
                        )}
                      </g>
                    ))}
                  </g>
                )
              })}
            </g>
          ))}
        </g>
      ))}
      {bounds.map(({ ties }, i) => (
        <g key={i} transform={`translate(0,${i ? bot : top})`}>
          {ties.map(({ note, kind, d }, k) => (
            <path
              key={k}
              data-tie={kind}
              d={d}
              fill="currentColor"
              opacity={muted.has(note.track) ? 0.32 : undefined}
            />
          ))}
        </g>
      ))}
    </>
  )
})

export function Score({ song, time, playing, muted, jump }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(920)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  const measure = barAt(song, time)
  const { start, end } = staffWindow(song.bars, measure, width)
  const view = useMemo(() => layoutScore(song, start, end, width), [song, start, end, width])
  const { w, height, top, bot, bars } = view
  const now = bars[measure - start]
  const point = now.points[Math.max(0, lower(now.points, time + 0.001, (g) => g.at) - 1)]
  const scale = width < 580 ? Math.max(1, w / Math.max(1, width * 1.65)) : 1
  const next = (delta: number) => {
    const dest = song.bars[measure + delta]
    if (dest) jump(dest.start)
  }
  useLayoutEffect(() => {
    const node = box.current
    if (node && node.scrollWidth > node.clientWidth)
      node.scrollLeft = Math.max(0, (point.x / w) * node.scrollWidth - node.clientWidth * 0.42)
  }, [point.x, view, w])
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
          fill="currentColor"
          onClick={(e) => {
            const transform = e.currentTarget.getScreenCTM()?.inverse()
            if (!transform) return
            const x = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform).x
            const b = bars.find((b) => x >= b.first && x <= b.first + b.span)
            if (b) {
              const nearest = b.points.reduce((a, z) => (Math.abs(z.x - x) < Math.abs(a.x - x) ? z : a))
              jump(nearest.at)
            }
          }}
        >
          <rect
            x={now.first}
            width={now.span}
            y="6"
            height={height - 12}
            rx="5"
            fill="#d6b36d"
            opacity=".16"
          />
          <Engraving view={view} muted={muted} />
          {playing &&
            now.staffs.map(({ upper, groups }, i) => (
              <g key={i} fill={upper ? '#087363' : '#a55210'} transform={`translate(0,${upper ? top : bot})`}>
                {groups.map((g, j) =>
                  g.dots.map(({ note, x, dy, at, until }, k) => {
                    if (muted.has(note.track) || time < at - 0.001 || time >= until) return null
                    return (
                      <Fragment key={j + '-' + k}>
                        <circle cx={x} cy={dy} r={g.grace ? 6 : 10} opacity=".22" />
                        {!g.grace && (
                          <text x={x - headOffset(g.duration)} y={dy}>
                            {headGlyph(g.duration)}
                          </text>
                        )}
                      </Fragment>
                    )
                  }),
                )}
              </g>
            ))}
          <path d={`M${point.x - 9} 7 V${height - 6}`} stroke="#0e816a" strokeWidth="2.3" opacity=".9" />
        </svg>
      </div>
      <button aria-label="下一小节" disabled={measure === song.bars.length - 1} onClick={() => next(1)}>
        <ChevronRight />
      </button>
    </div>
  )
}
