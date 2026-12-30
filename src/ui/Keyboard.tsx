import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Keyboard as Keys, AudioLines, Maximize2, Minimize2 } from 'lucide-react'
import { clamp, isWhite, keyName, type Note } from '../music/model'
import { colors } from '../audio/acoustics'
import type { Piano } from '../audio/piano'
import { whites, whiteIndex, fitSong, keyboardLayout } from './keys'
import { Waterfall } from './Waterfall'
import type { Scene } from './sky'
import type { Transport } from '../audio/transport'
const mini = Array.from({ length: 88 }, (_, i) => i + 21).sort(
  (a, b) => Number(isWhite(b)) - Number(isWhite(a)),
)
function countFor(w: number) {
  return w > 1100 ? 29 : w > 820 ? 22 : w > 630 ? 15 : w > 480 ? 12 : w > 370 ? 10 : 9
}
export function Keyboard({
  piano,
  roll,
  scene,
  active,
  open,
  hotkeys,
  setHotkeys,
  run,
  follow,
  ready,
  openSettings,
}: {
  piano: Piano
  roll?: Transport
  scene: Scene
  active: Note[]
  open: boolean
  hotkeys: boolean
  setHotkeys: (v: boolean) => void
  run: () => void
  follow: boolean
  ready: boolean
  openSettings: () => void
}) {
  const [w, resize] = useState(window.innerWidth),
    [full, setFull] = useState(false),
    [base, setBase] = useState(() => whiteIndex(w > 1100 ? 36 : w > 630 ? 48 : 60)),
    [names, setNames] = useState(false),
    [latch, setLatch] = useState(false)
  const [zoom, setZoom] = useState(false)
  const fit = useMemo(
    () => (roll ? fitSong(roll.song, w > 760 ? 25 : 14) : null),
    [roll, roll?.song, w > 760],
  )
  const [shifted, panTo] = useState<{ range: typeof fit; origin: number }>()
  const auto = fit && !zoom && follow && !full
  const count = full ? 52 : auto ? fit.count : countFor(w),
    first = clamp(auto ? (shifted?.range === fit ? shifted.origin : fit.first) : base, 0, 52 - count),
    a = whites[first],
    b = whites[first + count - 1],
    pressed = piano.manual,
    lead = active[0]?.pitch
  const layout = useMemo(() => keyboardLayout(first, count), [first, count])
  const keys = useRef<HTMLDivElement>(null)
  const lock = useRef(0),
    pointers = useRef(new Set<number>())
  const mapping = useMemo(() => {
    const firstC =
      a <= 60 && b >= 72 ? 60 : (whites.slice(first, first + count - 7).find((n) => n % 12 === 0) ?? a)
    const map = new Map<number, string>()
    if (hotkeys)
      for (let n = firstC; n <= Math.min(b, firstC + 15); n++) map.set(n, 'AWSEDFTGYHUJKOLP'[n - firstC])
    return map
  }, [hotkeys, first, a, b, count])
  useEffect(() => {
    const handle = () => {
      resize(innerWidth)
      if (innerWidth < 1001) setFull(false)
      else setZoom(false)
      setBase((prev) => {
        const a = whiteIndex(60),
          next = countFor(innerWidth)
        return prev <= a && prev + next - 1 < a ? whiteIndex(innerWidth > 630 ? 48 : 60) : prev
      })
    }
    window.addEventListener('resize', handle)
    return () => window.removeEventListener('resize', handle)
  }, [])
  useEffect(() => {
    if (
      follow &&
      lead &&
      !(lead >= a && lead <= b) &&
      !pressed.length &&
      !pointers.current.size &&
      Date.now() > lock.current
    ) {
      if (auto) panTo(undefined)
      else setBase(whiteIndex(lead) - Math.floor(count / 2))
      lock.current = Date.now() + 850
    }
  }, [lead, a, b, follow, pressed.length, count, auto])
  useEffect(() => {
    if (!piano.sustain) setLatch(false)
  }, [piano.sustain])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        open ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing ||
        e.target instanceof HTMLInputElement ||
        e.defaultPrevented ||
        (e.target instanceof Element && e.target.closest('.choicePos,[role="combobox"]'))
      )
        return
      if (e.key === 'Shift') piano.pedal(e.code, true)
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        run()
        return
      }
      for (const [n, k] of mapping)
        if (e.code === 'Key' + k) {
          e.preventDefault()
          piano.press(e.code, n)
        }
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') piano.pedal(e.code, false)
      piano.up(e.code)
    }
    const clear = () => {
      pointers.current.clear()
      piano.allUp()
      setLatch(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [piano, mapping, open, run])
  const move = (step: number) => {
    lock.current = Date.now() + 6000
    const origin = clamp(first + step, 0, 52 - count)
    if (auto) panTo({ range: fit, origin })
    else setBase(origin)
  }
  function handle(e: React.PointerEvent) {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-pitch]'),
      id = 'p' + e.pointerId
    const target = el?.dataset.pitch
    if (e.currentTarget.getAttribute('data-p' + e.pointerId) === target) return
    e.currentTarget.setAttribute('data-p' + e.pointerId, target ?? '')
    piano.up(id)
    if (el && target) {
      const rect = el.getBoundingClientRect()
      piano.press(
        id,
        +target,
        clamp(Math.round(piano.strength + ((e.clientY - rect.top) / rect.height) * 90 - 55), 15, 127),
      )
    }
  }
  function release(e: React.PointerEvent) {
    e.currentTarget.removeAttribute('data-p' + e.pointerId)
    pointers.current.delete(e.pointerId)
    piano.up('p' + e.pointerId)
  }
  function pan(e: React.PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect()
    const from = Math.round(((e.clientX - rect.left) * 52) / rect.width - count / 2)
    move(from - first)
  }
  const selection = keyName(a) + ' – ' + keyName(b)
  const strike = piano.lastStrike
  const marked = new Set([...pressed, ...active.map((n) => n.pitch)])
  return (
    <section
      className={'case' + (full ? ' full' : '')}
      data-compact={(roll && w / count < 24) || undefined}
      aria-label="演奏区"
    >
      <div className="deck">
        <button className="pianoLabel" title="调节钢琴音色" aria-label="调节钢琴音色" onClick={openSettings}>
          <i role="img" aria-label={ready ? '音源就绪' : '正在载入音源'} className={ready ? 'on' : ''} />
          <strong>Yamaha C5</strong>
          <em>{piano.midi.output ? '外接 MIDI' : colors[piano.color].name}</em>
        </button>
        <div className="pitchRange">
          <button aria-label="低一个八度" onClick={() => move(-7)} disabled={a === 21}>
            <ChevronLeft />
          </button>
          <span className="rangeText">{selection}</span>
          <div
            className="overview"
            role="slider"
            title={'拖动调整音域 · ' + selection}
            aria-label="键盘音域"
            aria-valuemin={0}
            aria-valuemax={52 - count}
            aria-valuenow={first}
            aria-valuetext={selection}
            tabIndex={full ? -1 : 0}
            aria-disabled={full}
            onKeyDown={(e) => {
              const key = {
                ArrowLeft: -1,
                ArrowRight: 1,
                ArrowUp: 1,
                ArrowDown: -1,
                PageUp: 7,
                PageDown: -7,
                Home: -52,
                End: 52,
              }[e.key]
              if (key) {
                e.preventDefault()
                move(key)
              }
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              pan(e)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) pan(e)
            }}
          >
            <svg viewBox="0 0 208 24" preserveAspectRatio="none" aria-hidden>
              {mini.map((n) => {
                const white = isWhite(n)
                return (
                  <rect
                    key={n}
                    x={4 * whiteIndex(n) + (white ? 0 : 2.5)}
                    width={white ? 3.45 : 2.6}
                    height={white ? 24 : 14}
                    fill={marked.has(n) ? '#ffb546' : white ? '#b5b6b3' : '#1c1c1b'}
                  />
                )
              })}
            </svg>
            <i style={{ left: (first / 52) * 100 + '%', width: (count / 52) * 100 + '%' }} />
          </div>
          <button aria-label="高一个八度" onClick={() => move(7)} disabled={b === 108}>
            <ChevronRight />
          </button>
        </div>
        <div className="pianoTools">
          {roll && follow && (
            <button
              className="zoom"
              aria-pressed={zoom}
              onClick={() => {
                setZoom(!zoom)
                panTo(undefined)
              }}
            >
              {zoom ? '适配' : '放大'}
            </button>
          )}
          <button className="expand" aria-pressed={full} onClick={() => setFull(!full)}>
            {full ? <Minimize2 /> : <Maximize2 />}
            {full ? '局部' : '88 键'}
          </button>
          <button aria-pressed={names} onClick={() => setNames(!names)} title="显示全部音名">
            音名
          </button>
          <button aria-pressed={hotkeys} onClick={() => setHotkeys(!hotkeys)}>
            <Keys />
            键位
          </button>
          <button
            aria-pressed={piano.sustain}
            onClick={() => {
              piano.pedal('latch', !latch)
              setLatch(!latch)
            }}
          >
            <AudioLines />
            延音
          </button>
        </div>
      </div>
      {!roll && (
        <div className="fallboard" aria-hidden>
          <span>
            {pressed.length && strike ? (
              <output>
                {[...new Set(pressed)]
                  .sort((a, b) => a - b)
                  .slice(0, 7)
                  .map(keyName)
                  .join('  ')}
                　力度 {strike.velocity}
              </output>
            ) : (
              'XIANJIAN'
            )}
          </span>
        </div>
      )}
      {roll && <Waterfall transport={roll} layout={layout} keysRef={keys} scene={scene} />}
      <div
        ref={keys}
        className="keys"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.preventDefault()
          pointers.current.add(e.pointerId)
          e.currentTarget.setPointerCapture(e.pointerId)
          handle(e)
        }}
        onPointerMove={(e) => {
          if (pointers.current.has(e.pointerId)) handle(e)
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onContextMenu={(e) => e.preventDefault()}
      >
        {layout.map(({ pitch: n, white, left, width }) => {
          const auto = active.find((x) => x.pitch === n)
          const down = pressed.includes(n) ? 'manual' : auto ? auto.hand || 'right' : ''
          return (
            <button
              type="button"
              key={(roll ? 'r' : 's') + n}
              data-pitch={n}
              aria-label={keyName(n) + (mapping.has(n) ? ' 按 ' + mapping.get(n) : '')}
              className={(white ? 'white' : 'black') + (down && !roll ? ' down ' + down : '')}
              style={{ left: left * 100 + '%', width: width * 100 + '%' }}
              onClick={(e) => {
                if (e.detail || ('pointerType' in e.nativeEvent && e.nativeEvent.pointerType)) return
                const id = 'key' + n
                piano.press(id, n)
                setTimeout(() => piano.up(id), 370)
              }}
            >
              <span className="cap">
                {mapping.get(n) && <kbd>{mapping.get(n)}</kbd>}
                {(names || n % 12 === 0) && <em className={n === 60 ? 'middle' : ''}>{keyName(n)}</em>}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
