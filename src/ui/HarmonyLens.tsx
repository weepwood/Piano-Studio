import { memo } from 'react'
import { harmonyAt } from '../music/harmony'
import type { Song } from '../music/model'

// The parent redraws on every playback frame. Only the song and bar matter here.
export const HarmonyLens = memo(function HarmonyLens({ song, bar }: { song: Song; bar: number }) {
  const h = harmonyAt(song, bar)
  return (
    <aside className="harmonyLens" aria-label="和声透镜">
      <div className="lensChord">
        <span>
          第 {bar + 1} 小节{h.quality && ' · ' + h.quality}
        </span>
        <strong>{h.name ?? (h.bass ? '待辨' : '休止')}</strong>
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
        <span>构成音</span>
        <b>{h.tones.join(' · ') || '—'}</b>
      </div>
      <div className="lensDetail">
        <div>
          {h.reading && (
            <b>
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
