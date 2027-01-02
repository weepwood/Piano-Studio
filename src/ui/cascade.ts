import { barAt, lower, clamp } from '../music/model'
import type { Transport } from '../audio/transport'
import type { KeyLayout } from './keys'
import { scenes, type Scene } from './sky'

export const horizon = 4.4
function brush(color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, alpha] of [
    [0, 'ff'],
    [0.15, 'b0'],
    [0.4, '4a'],
    [0.7, '12'],
    [1, '00'],
  ] as const)
    g.addColorStop(p, color + alpha)
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  return canvas
}
const manual = '#e8c0ff'
const palette = (scene: Scene) => [scenes[scene].left, scenes[scene].right, manual]
const onsets = (n: { at: number }) => n.at
type Beam = {
  x: number
  width: number
  strokes: CanvasGradient[]
  black: boolean
  el: HTMLElement
  lit: number
  next: number
  flare: number
  strength: number
}
type Spark = { x: number; start: number; vx: number; vy: number; life: number; size: number; ink: number }
type Dot = { x: number; y: number; r: number; alpha: number; next?: Dot }
export function cascade(
  c: CanvasRenderingContext2D,
  layout: KeyLayout,
  keys: HTMLElement,
  t: Transport,
  scene: Scene,
  w: number,
  h: number,
  reduce: boolean,
) {
  const colors = palette(scene),
    light = colors.map(brush)
  const hands = colors.slice(0, 2)
  const lanes = new Map<number, Beam>()
  const unit = (w / layout.length) * 1.68
  const simple = reduce || scene === 'clear'
  const embers: Spark[] = []
  const y = h - 1
  const px = y / horizon
  // Waterfall sets the two backing-store scales independently after pixel rounding.
  const { a: sx, d: sy } = c.getTransform()
  for (const [i, k] of layout.entries()) {
    const bw = clamp(w * k.width * (k.white ? 0.73 : 0.76), 3, 44)
    const center = w * k.center,
      x = center - bw / 2
    // The horizontal gradient stays on the key while the note falls.
    const strokes = hands.map((color) => {
      const g = c.createLinearGradient(x, 0, x + bw, 0)
      g.addColorStop(0, color + '95')
      g.addColorStop(0.09, color)
      g.addColorStop(0.5, color + 'cd')
      g.addColorStop(0.95, color)
      g.addColorStop(1, color + '91')
      return g
    })
    lanes.set(k.pitch, {
      x: center,
      width: bw,
      strokes,
      black: !k.white,
      el: keys.children[i] as HTMLElement,
      lit: -2,
      next: -1,
      flare: 0,
      strength: 0,
    })
  }
  const tail = Math.min(48, h * 0.13)
  const trail = hands.map((color) => {
    const g = c.createLinearGradient(0, 0, 0, tail)
    g.addColorStop(0, color + '00')
    g.addColorStop(1, color + '48')
    return g
  })
  const top = c.createLinearGradient(0, 0, 0, h * 0.12)
  top.addColorStop(0, '#0a1120d0')
  top.addColorStop(1, '#0a112000')
  // Consecutive glows and sparks set their own alpha. Reset only before opaque drawing.
  function shine(ink: number, x: number, y: number, rx: number, ry: number, alpha: number) {
    c.globalAlpha = alpha
    c.drawImage(light[ink], x - rx, y - ry, 2 * rx, 2 * ry)
  }
  function note(lane: Beam, ink: number, start: number, end: number, hit: boolean) {
    const bw = lane.width,
      x = lane.x - bw / 2
    const height = Math.max(2, end - start)
    const r = Math.min(6, bw * 0.26, height * 0.44)
    c.beginPath()
    if (!simple) {
      c.setTransform(sx, 0, 0, sy, 0, (start - tail + 2) * sy)
      c.fillStyle = trail[ink]
      c.fillRect(x, 0, bw, tail)
      c.setTransform(sx, 0, 0, sy, 0, 0)
      shine(ink, lane.x, (end + start) / 2, bw * 1.32, height * 0.65 + 14, 0.36)
      c.globalAlpha = 1
    }
    c.roundRect(x, start, bw, height, r)
    c.fillStyle = lane.strokes[ink]
    c.fill()
    c.strokeStyle = hit ? '#ffffff' : lane.black ? '#0b192c' : '#ffffffaa'
    c.stroke()
    c.fillStyle = '#ffffff95'
    c.fillRect(x + r, end - 2, bw - 2 * r, 1.45)
    if (height > 8 && bw > 8) {
      c.fillStyle = '#ffffff65'
      c.fillRect(x + 2, start + r, 1, height - r * 2)
    }
  }
  function strike(lane: Beam, ink: number, strength: number, now: number) {
    lane.flare = now
    lane.strength = strength
    if (simple) return
    const amount = Math.min(260 - embers.length, Math.round((w > 650 ? 33 : 15) * strength))
    for (let i = 0; i < amount; i++) {
      const life = 0.42 + Math.random() * 0.63
      embers.push({
        x: lane.x + (Math.random() - 0.5) * lane.width,
        start: now,
        life,
        vx: (Math.random() - 0.5) * Math.min(198, unit * 6),
        vy: (0.28 + Math.random()) * Math.min(280, h * 0.84),
        size: 0.55 + Math.random() * 1.65,
        ink,
      })
    }
  }
  const inks = [...colors, '#fff']
  const dots: Dot[] = []
  // One list per color and 8-bit opacity. A lone dot keeps its original precision.
  const buckets = new Array<Dot | undefined>(inks.length * 256)
  const pixel = 1 / Math.max(sx, sy)
  function canPair(a: Dot, b: Dot) {
    // Compound paths rasterize larger circles differently. Keep bright edges independent.
    if (Math.max(a.r, b.r) > pixel && Math.max(a.alpha, b.alpha) > 0.1) return false
    // A single fill would lose additive light if even the antialiased edges overlapped.
    const gap = a.r + b.r + 2 * pixel
    return Math.abs(a.x - b.x) > gap || Math.abs(a.y - b.y) > gap
  }
  function drawSparks(now: number) {
    if (!embers.length) return
    let stroke = ''
    for (let i = embers.length - 1; i >= 0; i--) {
      const s = embers[i],
        dt = (now - s.start) * 0.001,
        f = dt / s.life
      if (f >= 1) {
        embers[i] = embers.at(-1)!
        embers.pop()
        continue
      }
      const x = s.x + dt * s.vx,
        yy = y - dt * s.vy * (1 - 0.48 * f)
      const r = s.size * (1 - f * 0.6),
        alpha = (1 - f) ** 1.1
      if (r > 1) shine(s.ink, x, yy, r * 4, r * 4, alpha * 0.73)
      if (i % 5 === 0 && f < 0.46) {
        if (stroke !== colors[s.ink]) c.strokeStyle = stroke = colors[s.ink]
        c.globalAlpha = 0.75 - f
        c.lineWidth = r * 0.86
        c.beginPath()
        c.moveTo(x, yy)
        c.lineTo(x - s.vx * 0.025, yy + s.vy * 0.036 * (1 - f))
        c.stroke()
      }
      // 'lighter' lets us draw the cores after the glows and streaks. Reuse the
      // projected dots independently of the swap/pop that removes expired sparks.
      const key = (i % 3 ? s.ink : 3) * 256 + Math.round(Math.min(1, alpha) * 255)
      const dot = (dots[i] ??= { x, y: yy, r, alpha })
      dot.x = x
      dot.y = yy
      dot.r = r
      dot.alpha = alpha
      dot.next = buckets[key]
      buckets[key] = dot
    }
    let ink = -1
    for (let key = 0; key < buckets.length; key++) {
      let dot = buckets[key]
      if (!dot) continue
      buckets[key] = undefined
      const color = key >> 8
      if (color !== ink) {
        ink = color
        c.fillStyle = inks[ink]
      }
      c.globalAlpha = dot.next ? (key & 255) / 255 : dot.alpha
      while (dot) {
        c.beginPath()
        c.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2)
        if (dot.next && canPair(dot, dot.next)) {
          dot = dot.next
          c.moveTo(dot.x + dot.r, dot.y)
          c.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2)
        }
        c.fill()
        dot = dot.next
      }
    }
  }
  let previous = -1
  const song = t.song
  function frame(now: number) {
    const playing = t.sounding
    const time = t.position,
      region = t.region
    if (previous >= 0 && (!playing || time < previous || time - previous > 0.35)) embers.length = 0
    const continuous = playing && previous >= 0 && time >= previous && time - previous < 0.35
    c.clearRect(0, 0, w, h)
    const across = t.loop ? Math.min(horizon, region.b - time) : horizon
    for (let i = barAt(song, time); i < song.bars.length && song.bars[i].start <= time + across; i++) {
      const yy = y - (song.bars[i].start - time) * px
      c.fillStyle = '#c0dfff1c'
      c.fillRect(0, yy, w, 1)
      if (w > 560 && yy > 30 && yy < h - 35) {
        c.fillStyle = '#bdcfea9e'
        c.font = '11px ui-monospace,monospace'
        c.fillText(String(i + 1).padStart(2, '0'), 12, yy - 6)
      }
    }
    // The note head reaches the key at n.at. Pedal resonance never holds a key down.
    function slice(from: number, to: number, offset: number, live: boolean) {
      for (
        let i = lower(song.notes, live ? from - Math.max(0.36, song.tail) : from, onsets);
        i < song.notes.length;
        i++
      ) {
        const n = song.notes[i]
        if (n.at >= to) break
        if (t.muted.has(n.track)) continue
        const lane = lanes.get(n.pitch)
        if (!lane) continue
        const ink = (n.hand ? n.hand === 'left' : n.pitch < 60) ? 0 : 1
        const hit = live && n.at <= time
        if (hit && playing) {
          if (time < Math.max(n.off, n.at + 0.06)) lane.next = ink
          if (continuous ? n.at > previous : n.at >= time - 0.04)
            strike(lane, ink, 0.4 + n.velocity / 128, now)
        }
        if (n.off <= from) continue
        const bottom = y - (offset + n.at - from) * px
        const topY = Math.max(-h, Math.min(bottom - 5, y - (offset + Math.min(to, n.off) - from) * px + 2))
        note(lane, ink, topY, bottom, hit && playing)
      }
    }
    c.lineWidth = 1
    slice(time, time + across, 0, true)
    if (t.loop && across < horizon) {
      const duration = region.b - region.a
      for (let off = across; off < horizon; off += duration)
        slice(region.a, Math.min(region.b, region.a + horizon - off), off, false)
    }
    previous = playing ? time : -1
    c.fillStyle = top
    c.fillRect(0, 0, w, 0.12 * h)
    for (const pitch of t.piano.manual) {
      const lane = lanes.get(pitch)
      if (!lane) continue
      lane.next = 2
      if (lane.lit !== 2) strike(lane, 2, 1, now)
    }
    c.fillStyle = '#94eaff25'
    c.fillRect(0, y - 2, w, 3)
    c.fillStyle = '#c2eeffad'
    c.fillRect(0, y, w, 1)
    c.globalCompositeOperation = 'lighter'
    for (const lane of lanes.values()) {
      const ink = lane.next
      if (ink !== lane.lit) {
        lane.el.className =
          (lane.black ? 'black' : 'white') + (ink < 0 ? '' : ' down ' + ['left', 'right', 'manual'][ink])
        lane.lit = ink
      }
      lane.next = -1
      if (ink < 0) continue
      const flare = simple ? 0 : lane.strength * clamp(1 - (now - lane.flare) / 320, 0, 1) ** 2
      const size = clamp(lane.width, 10, 34)
      shine(ink, lane.x, y, size * (1.7 + flare), size * (1.9 + flare), 0.64)
      shine(ink, lane.x, y, size * (3.5 + flare), 12 + flare * 11, 0.98)
      shine(ink, lane.x, y, size * 0.66, h * 0.46, 0.26)
      c.globalAlpha = 1
      c.fillStyle = '#fff'
      c.fillRect(lane.x - size * 0.55, y - 2, size * 1.1, 3)
    }
    drawSparks(now)
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
    return t.status === 'playing' || embers.length > 0
  }
  return frame
}
