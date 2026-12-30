import { useRef, useLayoutEffect, type RefObject } from 'react'
import type { Transport } from '../audio/transport'
import { cascade, horizon } from './cascade'
import { landscape, type Scene } from './sky'
import type { KeyLayout } from './keys'

export function Waterfall({
  transport: t,
  layout,
  scene,
  keysRef,
}: {
  transport: Transport
  layout: KeyLayout
  scene: Scene
  keysRef: RefObject<HTMLDivElement | null>
}) {
  const base = useRef<HTMLCanvasElement>(null),
    roll = useRef<HTMLCanvasElement>(null)
  const wake = useRef<() => void>(() => {})
  const song = t.song
  useLayoutEffect(() => {
    const bg = base.current!,
      canvas = roll.current!
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    let id = 0,
      signature = ''
    const resize = () => {
      const keys = keysRef.current
      if (!keys) return // A later sibling may attach its ref after this layout effect.
      const { width: w, height: h } = canvas.getBoundingClientRect()
      const next = [w, h, media.matches, devicePixelRatio].join()
      if (w < 1 || h < 1 || signature === next) return
      signature = next
      cancelAnimationFrame(id)
      const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2800000 / (w * h)))
      function init(el: HTMLCanvasElement) {
        el.width = Math.round(w * ratio)
        el.height = Math.round(h * ratio)
        const c = el.getContext('2d')!
        c.setTransform(el.width / w, 0, 0, el.height / h, 0, 0)
        return c
      }
      const c = init(bg)
      landscape(c, w, h, scene)
      for (const k of layout) {
        if (k.white && k.pitch % 12 === 0) {
          c.fillStyle = '#c7ddff15'
          c.fillRect(k.left * w, 0, 1, h)
        }
        if (!k.white) {
          c.fillStyle = '#03081810'
          c.fillRect(k.left * w, 0, k.width * w, h)
        }
      }
      const paint = cascade(init(canvas), layout, keys, t, scene, w, h, media.matches)
      const tick = (now: number) => {
        id = paint(now) ? requestAnimationFrame(tick) : 0
      }
      wake.current = () => {
        if (id && t.status === 'playing') return
        cancelAnimationFrame(id)
        tick(performance.now())
      }
      tick(performance.now())
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    media.addEventListener('change', resize)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(id)
      wake.current = () => {}
      media.removeEventListener('change', resize)
    }
  }, [layout, t, song, scene, keysRef])
  useLayoutEffect(() => {
    wake.current()
  })
  return (
    <div className="sky">
      <canvas ref={base} aria-hidden />
      <canvas
        ref={roll}
        className="rain"
        role="img"
        aria-label="音符瀑布，点击定位到对应时间"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          let pos = t.position + (1 - (e.clientY - rect.top) / rect.height) * horizon
          if (t.loop && pos >= t.region.b) pos = t.region.a + ((pos - t.region.b) % (t.region.b - t.region.a))
          t.seek(pos)
        }}
      />
    </div>
  )
}
