import { shapeDynamics } from '../music/dynamics'
import { lower, clamp, type Song } from '../music/model'
import type { Piano } from './piano'

// A reopened catalogue performance keeps its notes. Reuse only the derived
// velocities, never the transport state, and let eviction release both together.
const dynamics = new WeakMap<Song, Uint8Array>()
function levelsFor(song: Song) {
  const cached = dynamics.get(song)
  if (cached) return cached
  const levels = shapeDynamics(song)
  if (levels) dynamics.set(song, levels)
  return levels
}

export type Segment = { a: number; b: number }
export class Transport {
  song: Song
  status: 'paused' | 'loading' | 'playing' = 'paused'
  private offset = 0
  private anchor = 0
  private cursor = 0
  private token = 0
  private timer = 0
  private lastPrep = -1
  private prefetching = -1
  private nextIndex = 0
  private rangeOrigin = 0
  private cycleTime = 0
  speed = 1
  loop = false
  section?: Segment
  muted = new Set<number>()
  onChange = () => {}
  onFinish = () => {}
  onError = (msg: string) => console.warn(msg)
  private levels?: Uint8Array
  expressive = true
  constructor(
    readonly piano: Piano,
    song: Song,
  ) {
    this.song = song
    this.levels = levelsFor(song)
  }
  private velocity(i: number) {
    return this.expressive && this.levels ? this.levels[i] : this.song.notes[i].velocity
  }
  get running() {
    return this.status !== 'paused'
  }
  // The AudioContext is started a little ahead of the first scheduled attack.
  get sounding() {
    return this.status === 'playing' && this.piano.time >= this.anchor
  }
  get region() {
    return this.section ?? { a: 0, b: this.song.duration }
  }
  get position() {
    if (this.status !== 'playing') return this.offset
    const { a, b } = this.region
    const raw = this.offset + Math.max(0, this.piano.time - this.anchor) * this.speed
    return this.loop && raw >= b ? a + ((raw - b) % (b - a)) : Math.min(raw, this.song.duration)
  }
  change(song: Song) {
    this.pause()
    this.song = song
    this.levels = levelsFor(song)
    this.offset = 0
    this.section = undefined
    this.loop = false
    this.muted.clear()
    this.onChange()
  }
  pause() {
    this.halt(false)
  }
  private halt(finished: boolean) {
    this.offset = this.position
    this.token++
    this.status = 'paused'
    clearInterval(this.timer)
    this.piano.stopAuto(finished)
    this.onChange()
  }
  setSpeed(factor: number) {
    const run = this.running
    this.pause()
    this.speed = factor
    this.onChange()
    if (run) void this.play()
  }
  seek(t: number, run = this.running) {
    this.pause()
    const { a, b } = this.region
    this.offset = this.loop ? clamp(t, a, b - 0.0001) : clamp(t, 0, b)
    this.onChange()
    if (run) void this.play()
  }
  setLoop(enabled: boolean, range?: Segment) {
    if (range && (range.b - range.a < 0.05 || range.a < 0 || range.b > this.song.duration + 0.001))
      throw Error('请设置有效的循环区间')
    const run = this.running
    this.pause()
    this.loop = enabled
    this.section = enabled ? range : undefined
    if (range && (this.offset < range.a || this.offset >= range.b)) this.offset = range.a
    this.onChange()
    if (run) void this.play()
  }
  select(allowed: number[]) {
    const run = this.running
    this.pause()
    this.muted = new Set(this.song.tracks.map((_, i) => i).filter((i) => !allowed.includes(i)))
    this.onChange()
    if (run) void this.play()
  }
  private segment(t: number, span: number) {
    const { notes } = this.song
    const result: { pitch: number; velocity: number }[] = []
    const end = lower(notes, t + span, (n) => n.at)
    for (let i = lower(notes, t, (n) => n.at); i < end; i++) {
      const n = notes[i]
      if (!this.muted.has(n.track)) result.push({ pitch: n.pitch, velocity: this.velocity(i) })
    }
    return result
  }
  private beginCycle(start: number, when: number) {
    const { notes, tail } = this.song
    this.nextIndex = lower(notes, start, (n) => n.at)
    this.cycleTime = when
    this.rangeOrigin = start
    for (let i = this.nextIndex - 1; i >= 0 && notes[i].at >= start - tail; i--) {
      if (notes[i].end > start + 0.015) this.enqueue(i, when, start - notes[i].at)
    }
  }
  private enqueue(i: number, when: number, offset = 0) {
    const n = this.song.notes[i]
    if (this.muted.has(n.track)) return
    const late = Math.max(0, this.piano.time - when),
      cut = this.loop && n.end >= this.region.b
    const duration = (Math.min(n.end, this.region.b) - n.at - offset) / this.speed - late
    // A written attack just before B may have only a few milliseconds left.
    // Keep on-time attacks, but still discard late/expired fragments. External
    // MIDI schedules note-off 0.1 ms early, so its timestamps must stay ordered.
    if (duration > 0.003 || (cut && !late && !offset && duration > 0.0001))
      this.piano.schedule(n.pitch, this.velocity(i), when + late, duration, offset / this.speed + late, cut)
  }
  private tick = () => {
    if (this.status !== 'playing') return
    const now = this.piano.time,
      { a, b } = this.region,
      { notes } = this.song
    if (!this.loop && this.position >= b) {
      this.halt(true)
      this.offset = b
      this.onChange()
      this.onFinish()
      return
    }
    const horizon = now + (this.piano.midi.output ? 0.14 : 0.32)
    if (
      this.loop &&
      horizon - this.cycleTime > this.song.duration / this.speed + 1 &&
      now - this.cursor > 1
    ) {
      this.piano.stopAuto()
      this.beginCycle(this.position, now)
    }
    this.cursor = now
    for (let guard = 0; guard < 20; guard++) {
      const limit = Math.min(b, this.rangeOrigin + (horizon - this.cycleTime) * this.speed)
      while (this.nextIndex < notes.length && notes[this.nextIndex].at < limit - 1e-8) {
        const idx = this.nextIndex++
        this.enqueue(idx, this.cycleTime + (notes[idx].at - this.rangeOrigin) / this.speed)
      }
      const edge = this.cycleTime + (b - this.rangeOrigin) / this.speed
      if (!this.loop || horizon < edge) break
      this.beginCycle(a, edge)
    }
    if (now - this.lastPrep > 0.54 && this.prefetching !== this.token && !this.piano.midi.output) {
      this.lastPrep = now
      const t = this.position,
        window = this.segment(t, Math.min(3.2 * this.speed, b - t))
      if (this.loop && b - t < 3 * this.speed) window.push(...this.segment(a, 3 * this.speed))
      const generation = this.token
      this.prefetching = generation
      void this.piano
        .prepare(window, true, () => generation === this.token)
        .catch(() => {
          if (this.token === generation) this.onError('音色预取失败，正在使用已加载单音')
        })
        .finally(() => {
          if (this.prefetching === generation) this.prefetching = -1
        })
    }
  }
  async play() {
    if (this.running || this.song.readOnly) return
    const { a, b } = this.region
    if (this.offset >= b - 0.0005 || this.offset < a) this.offset = a
    const token = ++this.token
    this.status = 'loading'
    this.onChange()
    try {
      const first = this.segment(this.offset, Math.min(1.45 * this.speed, b - this.offset))
      if (this.loop) first.push(...this.segment(a, Math.min(1, b - a)))
      const sounding: { pitch: number; velocity: number }[] = []
      for (let i = lower(this.song.notes, this.offset, (n) => n.at) - 1; i >= 0; i--) {
        const n = this.song.notes[i]
        if (n.at < this.offset - this.song.tail) break
        if (n.end > this.offset && !this.muted.has(n.track))
          sounding.push({ pitch: n.pitch, velocity: this.velocity(i) })
      }
      await Promise.all([
        this.piano.enable(),
        this.piano.midi.output
          ? Promise.resolve()
          : this.piano.prepare([...sounding, ...first], true, () => token === this.token),
      ])
      if (this.token !== token) return
      this.status = 'playing'
      this.anchor = this.piano.time + 0.045
      this.cursor = this.anchor
      this.lastPrep = -1
      this.beginCycle(this.offset, this.anchor)
      this.timer = window.setInterval(this.tick, 25)
      this.tick()
      this.onChange()
    } catch (err) {
      if (this.token === token) {
        this.pause()
        this.onError(err instanceof Error ? err.message : '无法启动声音')
      }
    }
  }
}
