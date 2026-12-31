import { Fragment, memo, useMemo } from 'react'
import { currentSegment, harmonySegments, type HarmonySegment } from '../music/harmony'
import { beatGroup } from '../music/rhythm'
import type { Song } from '../music/model'

type LensProps = { song: Song; bar: number; time?: number; jump?: (time: number) => void }

// The clock advances every frame. Reanalyze on bar changes and redraw the
// panel only at a segment boundary, including backwards seeks while paused.
export function HarmonyLens({ song, bar, time = song.bars[bar].start, jump }: LensProps) {
  const segments = useMemo(() => harmonySegments(song, bar), [song, bar])
  return (
    <Panel
      bar={bar}
      unit={beatGroup(song.bars[bar])}
      segments={segments}
      current={currentSegment(segments, time)}
      jump={jump}
    />
  )
}

const Panel = memo(function Panel({
  bar,
  unit,
  segments,
  current: h,
  jump,
}: {
  bar: number
  unit: number
  segments: HarmonySegment[]
  current: HarmonySegment
  jump?: LensProps['jump']
}) {
  return (
    <aside className="harmonyLens" aria-label="和声透镜">
      <div className="lensChord">
        <span>
          第 {bar + 1} 小节{h.quality && ' · ' + h.quality}
          {h.inferred && ' · 推测'}
        </span>
        {segments.length === 1 ? (
          <strong>{h.name ?? (h.bass ? '待辨' : '休止')}</strong>
        ) : (
          <div className="lensSequence" role="group" aria-label="本小节和弦进行">
            {segments.map((s, i) => {
              const first = Math.round(s.startBeat / unit) + 1
              const last = Math.round(s.endBeat / unit)
              const label = (first === last ? first : first + '–' + last) + ' 拍'
              return (
                <Fragment key={s.startBeat}>
                  {i > 0 && <span aria-hidden="true">→</span>}
                  <button
                    type="button"
                    aria-current={s === h ? 'step' : undefined}
                    aria-label={'第 ' + label + '，' + s.name + (s.inferred ? '，推测' : '')}
                    title={'定位到第 ' + first + ' 拍 · 置信度 ' + s.confidence}
                    onClick={() => jump?.(s.start)}
                  >
                    <b>{s.name}</b>
                    <small>{label}</small>
                  </button>
                </Fragment>
              )
            })}
          </div>
        )}
      </div>
      <div className="lensPitches">
        <span>
          低音 <b>{h.bass ?? '—'}</b>
        </span>
        <span>
          旋律最高音 <b>{h.melody ?? '—'}</b>
        </span>
      </div>
      <div className="lensTones">
        <span>{h.inferred ? '实奏音级' : '构成音'}</span>
        <b>{h.tones.join(' · ') || '—'}</b>
      </div>
      <div className="lensDetail">
        <div>
          {h.reading && (
            <b>
              {h.inferred && '推测 '}
              {h.reading.key} · {h.reading.degree} 级 · {h.reading.function}功能
            </b>
          )}
          {h.name && <span>置信度 {h.confidence}</span>}
          {h.extra.length > 0 && (
            <span title={h.extra.join('、')}>
              和弦外音 {h.extra.length > 3 ? h.extra.length + ' 个音级' : h.extra.join('、')}
            </span>
          )}
        </div>
        <p>{h.explanation}</p>
      </div>
    </aside>
  )
})
