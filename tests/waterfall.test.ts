import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Piano } from '../src/audio/piano'
import { Transport } from '../src/audio/transport'
import { library } from '../src/library'
import { midi } from '../src/music/midi'
import { cascade } from '../src/ui/cascade'
import { fitSong, keyboardLayout } from '../src/ui/keys'

const e = library.find((item) => item.id === '1727')!
const song = midi(readFileSync('public/scores/1727.mid'), e.title, {
  pickup: e.pickup,
  hands: e.hands.split('').map((h) => (h === 'l' ? 'left' : 'right')),
})

// Run directly with node --import tsx tests/waterfall.test.ts to print per-frame counts.
for (const [w, h, dpr] of [
  [1440, 460, 1801 / 1440], // Original fixture, with different effective X/Y scales.
  [1440, 460, 1],
  [1440, 460, 2],
  [2560, 900, 2],
]) {
  // Match Waterfall.resize, including the backing-store pixel cap in immersive mode.
  const ratio = Math.min(dpr, 2, Math.sqrt(2800000 / (w * h)))
  const width = Math.round(w * ratio),
    height = Math.round(h * ratio)
  test(`密集瀑布流保持音条、粒子与分手高亮，限制每帧 Canvas 操作 · ${width}×${height}`, (t) => {
    const piano = { time: 0, manual: [] as number[], stopAuto() {} }
    const transport = new Transport(piano as unknown as Piano, song)
    transport.status = 'playing'
    const { first, count } = fitSong(song, 25)
    const layout = keyboardLayout(first, count)
    const keys = { children: layout.map(() => ({ className: '' })) }
    let seed = 1029
    t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
    let calls: Record<string, number> = {}
    const record = (name: string) => (calls[name] = (calls[name] ?? 0) + 1)
    const scale = { a: width / w, d: height / h }
    let atBase = true
    let composite = 'source-over'
    let circle: number[] | undefined, move: number[] | undefined
    const c = new Proxy(
      {},
      {
        get:
          (_, name: string) =>
          (...args: number[]) => {
            record(name)
            if (name === 'getTransform') return scale
            if (name === 'setTransform') {
              const [a, b, c, d, x, y] = args
              atBase = a === scale.a && d === scale.d && b === 0 && c === 0 && x === 0 && y === 0
            }
            if (name === 'roundRect' || name === 'clearRect') assert.ok(atBase, '拖尾变换未复原')
            if (name === 'beginPath') circle = move = undefined
            if (name === 'moveTo') move = args
            if (name === 'arc') {
              assert.equal(composite, 'lighter')
              const [x, y, r] = args
              if (circle) {
                const [px, py, pr] = circle
                assert.ok(Math.hypot(px - x, py - y) > pr + r, '重叠粒子必须独立叠加')
                assert.deepEqual(move, [x + r, y], '合并的圆之间不能有连线')
              }
              circle = args
              move = undefined
            }
            if (name.endsWith('Gradient')) return { addColorStop() {} }
          },
        set: (_, name, value) => {
          if (name === 'globalCompositeOperation') composite = value
          record('writes')
          return true
        },
      },
    ) as CanvasRenderingContext2D
    const previous = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', { createElement: () => ({ getContext: () => c }) })
    try {
      const frame = cascade(c, layout, keys as unknown as HTMLElement, transport, 'polar', w, h, false)
      const frames = 120
      for (let i = -60; i < frames; i++) {
        if (i === 0) calls = {}
        piano.time = 1 + i / 60
        assert.equal(frame(piano.time * 1000), true)
        assert.equal(composite, 'source-over')
        const active = song.notes.filter(
          (n) => n.at <= piano.time && piano.time < Math.max(n.off, n.at + 0.06),
        )
        for (const [j, k] of layout.entries()) {
          const hit = active.findLast((n) => n.pitch === k.pitch)
          assert.equal(
            keys.children[j].className,
            (k.white ? 'white' : 'black') + (hit ? ' down ' + hit.hand : ''),
          )
        }
      }
      const total = Object.values(calls).reduce((a, b) => a + b, 0)
      const transforms = ['save', 'restore', 'translate', 'scale', 'setTransform'].reduce(
        (n, name) => n + (calls[name] ?? 0),
        0,
      )
      t.diagnostic(
        JSON.stringify({
          width,
          height,
          frames,
          operations: total / frames,
          transforms: transforms / frames,
          writes: calls.writes / frames,
          paths: calls.beginPath / frames,
          notes: calls.roundRect / frames,
          sparks: calls.arc / frames,
        }),
      )
      assert.equal(calls.clearRect, frames)
      // Pin the work shown on screen so dropping notes or particles cannot pass the budget.
      assert.equal(calls.roundRect, 12066)
      assert.equal(calls.arc, 29158)
      assert.ok(!calls.createLinearGradient && !calls.createRadialGradient)
      assert.ok(transforms <= 2 * calls.roundRect)
      assert.ok(calls.beginPath < (dpr === 2 && w === 1440 ? 364 : 358) * frames)
      assert.ok(calls.writes < (w === 2560 ? 1090 : 990) * frames)
      assert.ok(total < (w === 2560 ? 3050 : 2850) * frames)
      transport.pause()
      assert.equal(frame(3000), false)
      assert.ok(keys.children.every((k) => !k.className.includes('down')))
    } finally {
      if (previous === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previous)
    }
  })
}
