// The landscape is drawn into its own canvas only on resize or scene changes.
export const scenes = {
  polar: {
    label: '极光',
    swatch: 'linear-gradient(135deg,#8dffec,#437cfc)',
    left: '#ffb765',
    right: '#54eaff',
  },
  dusk: {
    label: '暮色',
    swatch: 'linear-gradient(135deg,#ffc16d,#ee6590)',
    left: '#ffb25e',
    right: '#ff94cd',
  },
  clear: { label: '纯净', swatch: '#40526a', left: '#f8ba79', right: '#80dcef' },
}
export type Scene = keyof typeof scenes
export function landscape(c: CanvasRenderingContext2D, w: number, h: number, scene: Scene) {
  let seed = 2687
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const dusk = scene === 'dusk'
  const sky = c.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#0a1120')
  sky.addColorStop(0.38, dusk ? '#261e41' : '#102040')
  sky.addColorStop(0.82, dusk ? '#a65861' : '#205984')
  sky.addColorStop(1, '#0b111d')
  c.fillStyle = scene === 'clear' ? '#0d1726' : sky
  c.fillRect(0, 0, w, h)
  if (scene === 'clear') return
  function glow(x: number, y: number, rx: number, ry: number, col: string) {
    c.save()
    c.translate(x, y)
    c.scale(rx, ry)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, col)
    g.addColorStop(1, col.slice(0, 7) + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  glow(0.22 * w, h * 0.55, w * 0.45, h * 0.55, dusk ? '#ff886935' : '#225ad644')
  glow(0.72 * w, h * 0.82, w * 0.55, h * 0.45, dusk ? '#ff9e7199' : '#52ddfa44')
  c.globalCompositeOperation = 'lighter'
  // Smooth ribbons, with a separate, fine-grained curtain of light.
  for (let l = 0; l < 2; l++) {
    const wave = (x: number) =>
      h * (0.35 + 0.23 * Math.sin(5.7 * x - 1.4 + l * 0.9) + 0.07 * Math.sin(11 * x + 1.7 * l) + 0.12 * l)
    const color = dusk ? ['#fe776f', '#e698fc'][l] : ['#47ffd9', '#839bff'][l]
    const step = w > 800 ? 1.5 : 1
    const strip = c.createLinearGradient(0, -0.47 * h, 0, 0.06 * h)
    for (const [p, a] of [
      [0, '00'],
      [0.53, '40'],
      [0.82, 'ac'],
      [0.88, 'ff'],
      [0.955, '30'],
      [1, '00'],
    ] as const)
      strip.addColorStop(p, color + a)
    c.fillStyle = strip
    for (let x = -0.08 * w; x < w; x += step) {
      const u = x / w,
        y = wave(u)
      const intensity = 0.54 + 0.2 * Math.sin(u * 55) + 0.18 * Math.cos(u * 104) + rnd() * 0.32
      c.save()
      c.translate(x, y)
      c.transform(1, 0, -0.23, 1, 0, 0)
      c.globalAlpha = intensity * (l ? 0.125 : 0.215) * Math.min(1, (y / h) * 3)
      c.fillRect(0, -0.47 * h, step + 0.2, 0.53 * h)
      c.restore()
    }
  }
  // Fine dust and occasional diffraction spikes.
  for (let i = 0; i < (w * h) / 310; i++) {
    const x = rnd() * w,
      y = rnd() * h * 0.87,
      r = Math.pow(rnd(), 7),
      size = 0.3 + r * 0.9
    c.globalAlpha = (0.22 + 0.64 * rnd()) * (y > 0.64 * h ? 0.58 : 1)
    c.fillStyle = rnd() < 0.16 ? '#ffd397' : '#a2d7ff'
    c.beginPath()
    c.arc(x, y, size, 0, Math.PI * 2)
    c.fill()
    if (r > 0.86) {
      glow(x, y, 6, 6, '#84caff5a')
      if (r > 0.969) {
        c.fillRect(x - 0.32, y - 4, 0.64, 8)
        c.fillRect(x - 3, y - 0.32, 6, 0.64)
      }
    }
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  // Three seeded, progressively darker ridges. Keep the keyboard edge clear.
  for (let l = 0; l < 3; l++) {
    const path = new Path2D()
    let jitter = 0
    path.moveTo(0, h)
    for (let i = 0; i <= w + 1; i++) {
      const x = i / w
      jitter = 0.87 * jitter + rnd() - 0.5
      const peak =
        0.055 * Math.sin(16 * x + l * 4) +
        0.034 * Math.sin(x * 37 + 2 * l) +
        0.018 * Math.cos(95 * x + l) +
        0.011 * Math.sin(184 * x)
      const base = 0.825 + 0.077 * l - 0.16 * Math.pow(Math.abs(2 * x - 1), 2)
      path.lineTo(i, h * (base + peak + jitter * 0.009))
    }
    path.lineTo(w, h)
    const slope = c.createLinearGradient(0, h * 0.55, 0, h)
    slope.addColorStop(0, (dusk ? ['#683750', '#3b2843', '#1b1831'] : ['#234870', '#112b49', '#071328'])[l])
    slope.addColorStop(1, l === 2 ? '#060c17' : dusk ? '#884955' : '#286182')
    c.fillStyle = slope
    c.fill(path)
  }
  const mist = c.createLinearGradient(0, h * 0.6, 0, h)
  mist.addColorStop(0, '#070d1900')
  mist.addColorStop(1, '#050a15dc')
  c.fillStyle = mist
  c.fillRect(0, h * 0.6, w, h * 0.4)
}
