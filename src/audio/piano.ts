import {
  colors,
  type Color,
  amplitude,
  defaultMechanics,
  cutoff,
  releaseGain,
  stereoRms,
  prepareKey,
  damperTail,
  chamber,
  playbackRatio,
} from './acoustics'
import info from './samples.json'
import { bytes } from '../assets'
import { clamp } from '../music/model'
import { Ports } from './midi-ports'
type Sample = keyof typeof info
export type Quality = 1 | 3 | 5 | 16
export const root = (pitch: number) => Math.round((pitch - 21) / 3) * 3 + 21
export const layer = (v: number, q: Quality) =>
  q === 16
    ? Math.floor((clamp(v, 1, 127) - 1) / 8) + 1
    : q === 1
      ? 8
      : q === 3
        ? v < 46
          ? 2
          : v < 90
            ? 8
            : 14
        : v < 31
          ? 2
          : v < 58
            ? 5
            : v < 82
              ? 8
              : v < 105
                ? 11
                : 14
const sample = (p: number, v: number, q: Quality) => ('v' + layer(v, q) + '-' + root(p)) as Sample
interface Voice {
  pitch: number
  start: number
  src: AudioBufferSourceNode
  env: GainNode
  auto: boolean
  end: number
  level: number
  rms: number
  stopped: boolean
}
type Finger = {
  pitch: number
  voice?: Voice
  deferred?: boolean
  epoch: number
  started: number
  midi?: boolean
}
export class Piano {
  context?: AudioContext
  private decoder?: OfflineAudioContext
  private bus?: GainNode
  private send?: GainNode
  private dry?: GainNode
  private inputs = new Map<number, BiquadFilterNode>()
  private levels = new WeakMap<AudioBuffer, number>()
  private bank = new Map<Sample, AudioBuffer>()
  private pending = new Map<Sample, Promise<AudioBuffer>>()
  private playing = new Set<Voice>()
  private fingers = new Map<string, Finger>()
  private sustained = new Set<Voice>()
  private epoch = 0
  private pedals = new Set<string>()
  private small = matchMedia('(max-width: 768px)').matches
  private ceiling = (this.small ? 88 : 224) * 1024 ** 2
  private rate = this.small ? 32000 : 44100
  private bass?: BiquadFilterNode
  private treble?: BiquadFilterNode
  private pedalDepth = 0
  private alternate = 0

  color: Color = 'concert'
  manualMechanical = defaultMechanics.manualMechanical
  autoMechanical = defaultMechanics.autoMechanical
  resonance = 0.58
  lastStrike?: { pitch: number; velocity: number }
  private loading = 0
  private reserveBank = new Map<number, AudioBuffer>()
  private cacheBytes = 0
  private reserveBytes = 0
  private bufferBytes(b: AudioBuffer) {
    return b.length * b.numberOfChannels * 4
  }
  private warming = false
  // Short, real attacks keep high-speed passages playable on a cache miss.
  private async warmAttacks() {
    if (this.warming || this.reserveBank.size === 30) return
    this.warming = true
    const generation = this.loading
    try {
      const decoder = new OfflineAudioContext(2, 1, 32000)
      const roots = Array.from({ length: 30 }, (_, i) => 21 + i * 3).sort(
        (a, b) => Math.abs(a - 60) - Math.abs(b - 60),
      )
      for (let i = 0; i < roots.length && generation === this.loading; i += 3) {
        await Promise.allSettled(
          roots.slice(i, i + 3).map(async (r) => {
            if (this.reserveBank.has(r)) return
            const b = await decoder.decodeAudioData((await bytes('attacks/' + r + '.mp3')).buffer)
            if (generation !== this.loading) return
            this.levels.set(b, prepareKey(b, r, info[sample(r, 64, 1)].onset))
            this.reserveBank.set(r, b)
            this.reserveBytes += this.bufferBytes(b)
          }),
        )
        this.prune()
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
    } finally {
      this.warming = false
    }
  }
  setColor(name: Color) {
    this.color = name
    const profile = colors[name]
    this.bass?.gain.setTargetAtTime(profile.bass, this.time, 0.025)
    this.treble?.gain.setTargetAtTime(profile.treble, this.time, 0.025)
    this.setRoom(profile.air)
  }
  quality: Quality = this.small ? 5 : 16
  volume = 0.75
  room = 0.19
  strength = 78
  midi = new Ports()
  update = () => {}
  error = (s: string) => {
    console.warn(s)
  }
  constructor() {
    this.midi.onInput = (d) => {
      const op = d[0] >> 4,
        k = 'm' + (d[0] & 15) + '-' + d[1]
      if (op === 9 && d[2]) {
        this.up(k)
        this.press(k, d[1], d[2])
      } else if (op === 8 || op === 9) this.up(k)
      if (op === 11 && d[1] === 64) {
        this.pedalDepth = d[2] < 64 ? d[2] / 64 : 0
        this.pedal('midi', d[2] >= 64)
      }
      if (op === 11 && [120, 123].includes(d[1])) this.allUp()
    }
  }
  get manual() {
    return [...this.fingers.values()].map((z) => z.pitch)
  }
  get sustain() {
    return this.pedals.size > 0
  }
  get time() {
    return this.context?.currentTime || 0
  }
  get memory() {
    const set = new Set([...this.bank.values(), ...this.reserveBank.values()])
    for (const v of this.playing) if (v.src.buffer) set.add(v.src.buffer)
    let s = 0
    for (const b of set) s += b.length * b.numberOfChannels * 4
    return s
  }
  get size() {
    return this.bank.size
  }
  get voices() {
    return this.playing.size
  }
  get budget() {
    return this.ceiling
  }
  get polyphony() {
    return this.small ? 48 : 96
  }
  enable() {
    if (!this.context) {
      const c = (this.context = new AudioContext({ latencyHint: 'interactive' }))
      const master = (this.bus = c.createGain()),
        limiter = c.createDynamicsCompressor()
      limiter.threshold.value = -6
      limiter.ratio.value = 12
      limiter.knee.value = 5
      limiter.attack.value = 0.002
      limiter.release.value = 0.18
      master.gain.value = this.volume
      master.connect(limiter)
      limiter.connect(c.destination)
      const dry = (this.dry = c.createGain())
      const bass = (this.bass = c.createBiquadFilter()),
        treble = (this.treble = c.createBiquadFilter())
      bass.type = 'lowshelf'
      bass.frequency.value = 225
      bass.gain.value = colors[this.color].bass
      treble.type = 'highshelf'
      treble.frequency.value = 2650
      treble.gain.value = colors[this.color].treble
      dry.connect(bass)
      bass.connect(treble)
      treble.connect(master)
      const reverb = c.createConvolver()
      reverb.buffer = chamber(c)
      const send = (this.send = c.createGain())
      send.gain.value = this.room
      treble.connect(reverb)
      reverb.connect(send)
      send.connect(master)
    }
    return this.context.state === 'running' ? Promise.resolve() : this.context.resume()
  }
  // Share one filter per register so dense chords need no extra filters.
  private input(pitch: number) {
    const frequency = cutoff(pitch)
    let node = this.inputs.get(frequency)
    if (!node) {
      node = this.context!.createBiquadFilter()
      node.type = 'highpass'
      node.frequency.value = frequency
      node.Q.value = -3.01
      node.connect(this.dry!)
      this.inputs.set(frequency, node)
    }
    return node
  }
  setVolume(v: number) {
    this.volume = v
    this.bus?.gain.setTargetAtTime(v, this.time, 0.01)
  }
  setRoom(v: number) {
    this.room = v
    this.send?.gain.setTargetAtTime(v, this.time, 0.02)
  }
  clear() {
    this.bank.clear()
    this.reserveBank.clear()
    this.cacheBytes = this.reserveBytes = 0
    this.loading++
  }
  private prune() {
    if (this.cacheBytes + this.reserveBytes <= this.ceiling) return
    const live = new Set<AudioBuffer | null>()
    for (const z of this.playing) live.add(z.src.buffer)
    for (const [key, b] of this.bank) {
      if (live.has(b)) continue
      this.bank.delete(key)
      this.cacheBytes -= this.bufferBytes(b)
      if (this.cacheBytes + this.reserveBytes <= this.ceiling * 0.94) break
    }
  }
  private hit(id: Sample) {
    const b = this.bank.get(id)
    if (b) {
      this.bank.delete(id)
      this.bank.set(id, b)
    }
    return b
  }
  private load(id: Sample) {
    const b = this.hit(id)
    if (b) return Promise.resolve(b)
    const pending = this.pending.get(id)
    if (pending) return pending
    const current = this.loading
    const task = bytes('keys/' + id + '.mp3')
      .then(async (a) => {
        this.decoder ??= new OfflineAudioContext(2, 1, this.rate)
        const buffer = await this.decoder.decodeAudioData(a.buffer)
        this.levels.set(
          buffer,
          id.startsWith('v')
            ? prepareKey(buffer, Number(id.split('-')[1]), info[id].onset)
            : stereoRms(buffer),
        )
        if (this.loading === current) {
          this.bank.set(id, buffer)
          this.cacheBytes += this.bufferBytes(buffer)
        }
        this.prune()
        return buffer
      })
      .finally(() => this.pending.delete(id))
    this.pending.set(id, task)
    return task
  }
  async preload() {
    const keys = [60, 63, 66, 69, 72, 57, 54, 48]
    await Promise.all(keys.map((n) => this.load(sample(n, this.strength, this.quality))))

    void this.warmAttacks().catch(() => {})
    if (this.quality >= 5) this.effects(60)
    if (!this.small && this.quality === 16) {
      const e = this.loading
      void this.prepare(
        [60, 63, 66, 69, 72].flatMap((pitch) => [40, 106].map((velocity) => ({ pitch, velocity }))),
        false,
        () => e === this.loading,
      ).catch(() => {})
    }
  }
  async prepare(notes: { pitch: number; velocity: number }[], effects = true, nowPlaying = () => true) {
    const q = this.quality,
      ids = new Set<Sample>()
    const epoch = this.loading
    for (const n of notes) ids.add(sample(n.pitch, n.velocity, q))
    // Keep the earliest attacks in memory if the input has many simultaneous layers.
    const queue = [...ids].slice(0, this.small ? 14 : 32)
    const batch = this.small ? 3 : 5
    for (let i = 0; i < queue.length; i += batch) {
      if (!nowPlaying() || epoch !== this.loading || q !== this.quality) return
      await Promise.all(queue.slice(i, i + batch).map((id) => this.load(id)))
    }
    if (effects && this.quality >= 5 && nowPlaying()) {
      for (const p of new Set(notes.slice(0, 18).map((n) => n.pitch))) {
        if (this.pending.size > 8) break
        this.effects(p, true)
      }
    }
  }
  async audition() {
    const pitch = 60,
      velocity = this.strength
    const e = this.epoch
    await Promise.all([this.enable(), this.prepare([{ pitch, velocity }], false)])
    if (this.quality >= 5) this.effects(pitch)
    if (this.epoch !== e || this.midi.output) return
    this.voice(pitch, velocity, this.time, 0.74, 0, false)
  }
  private effects(pitch: number, auto = false) {
    const keys: string[] = []
    if (this.resonance > 0) keys.push('h-' + root(pitch))
    if ((auto ? this.autoMechanical : this.manualMechanical) > 0) {
      keys.push('r-' + pitch)
      if (!auto) keys.push('pedalU1', 'pedalD1', 'pedalU2', 'pedalD2')
    }
    for (const key of keys) if (key in info) void this.load(key as Sample).catch(() => {})
  }
  private keyUp(z: Voice, at: number, sustained = false) {
    const mix = z.auto ? this.autoMechanical : this.manualMechanical
    if (!mix || this.quality < 5 || !z.pitch) return
    const key = ('r-' + z.pitch) as Sample
    const buffer = this.bank.get(key)
    if (!buffer) return
    const gain = releaseGain(mix, z.rms, this.levels.get(buffer) ?? info[key].rms)
    this.effect(key, sustained ? gain * 0.65 : gain, at, z.auto)
  }
  private alternative(pitch: number, v: number) {
    let best = Infinity,
      found: Sample | undefined
    for (const k of this.bank.keys()) {
      if (k[0] !== 'v') continue
      const [layer, base] = k.slice(1).split('-').map(Number)
      const distance = Math.abs(base - pitch)
      if (distance > 4) continue
      const cost = distance * 6 + Math.abs((layer - 0.5) * 8 - v) * 0.115
      if (cost < best) {
        found = k
        best = cost
      }
    }
    return found
  }
  private effect(key: string, level: number, at: number, isAuto: boolean, rate = 1) {
    if (level < 0.0001) return
    const b = this.hit(key as Sample)
    if (!b || !this.context || !this.dry || this.playing.size >= this.polyphony) return
    this.sound(
      0,
      b,
      level,
      at,
      rate,
      0,
      Math.min(b.duration / rate, 1.5),
      isAuto,
      false,
      key.startsWith('h-') ? Number(key.slice(2)) : 0,
    )
  }
  private sound(
    pitch: number,
    buffer: AudioBuffer,
    level: number,
    start: number,
    rate: number,
    offset: number,
    duration: number,
    auto: boolean,
    cut: boolean,
    register = pitch,
  ) {
    const c = this.context!,
      src = c.createBufferSource(),
      env = c.createGain()
    src.buffer = buffer
    src.playbackRate.value = rate
    src.connect(env)
    env.connect(this.input(register))
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(level, start + Math.min(duration / 2, offset > 0.1 ? 0.012 : 0.002))
    const end = start + duration,
      z: Voice = {
        pitch,
        start,
        src,
        env,
        auto,
        end,
        level,
        rms: level * (this.levels.get(buffer) ?? 0),
        stopped: false,
      }
    this.playing.add(z)
    src.onended = () => {
      this.playing.delete(z)
      this.prune()
      this.sustained.delete(z)
      src.disconnect()
      env.disconnect()
    }
    src.start(start, offset)
    if (isFinite(duration)) {
      const tail = cut ? 0.027 : damperTail(pitch, duration)
      env.gain.setTargetAtTime(0.000001, end, tail / 5.5)
      src.stop(end + tail)
    }
    return z
  }
  private voice(
    pitch: number,
    v: number,
    when: number,
    d: number,
    offset: number,
    auto: boolean,
    cut = false,
  ) {
    let key = sample(pitch, v, this.quality),
      r = root(pitch),
      b = this.hit(key)
    if (!b) {
      void this.load(key).catch(() => this.error('部分采样未加载，请检查音源或网络'))
      const fallback = this.alternative(pitch, v)
      if (fallback && (fallback.endsWith('-' + r) || !this.reserveBank.has(r))) {
        key = fallback
        b = this.hit(key)
        r = Number(key.split('-')[1])
      } else if (this.reserveBank.has(r)) {
        key = sample(r, 64, 1)
        b = this.reserveBank.get(r)
      }
    }
    if (!b) return
    const meta = info[key]
    if (!('cents' in meta)) return
    const rate = playbackRatio(pitch, r, meta.cents),
      at = Math.max(when, this.time)
    const pos = Math.max(0, meta.onset - 0.003) + offset * rate
    if (pos >= b.duration || d <= 0) return
    if (this.playing.size >= this.polyphony) {
      const active = [...this.playing].filter((z) => !z.stopped)
      if (active.length >= this.polyphony) {
        const value = (z: Voice) =>
          (z.pitch ? 1 : 0) +
          (z.auto ? 0 : 2) +
          (z.end < at ? 0 : 1) +
          z.level / (1 + Math.max(0, at - z.start))
        this.release(
          active.reduce((a, b) => (value(a) < value(b) ? a : b)),
          true,
        )
      }
    }
    const level = Math.min(
      amplitude(pitch, v, this.levels.get(b) ?? meta.rms),
      0.64 / Math.max(0.02, meta.stereoPeak),
    )
    // A second blow transfers energy to the same strings. Fade the old
    // sustained strike instead of stacking a new full-volume copy on it.
    for (const prior of this.sustained) if (prior.pitch === pitch && !auto) this.release(prior, true)
    const z = this.sound(pitch, b, level, at, rate, pos, d, auto, cut)
    if (this.quality >= 5) {
      if (isFinite(d) && d < 0.8 && !cut) this.keyUp(z, at + d)
      if (!offset && ((!auto && this.sustain) || (auto && d > 0.68)))
        this.effect(
          'h-' + root(pitch),
          this.resonance * 0.19 * (v / 110),
          at + 0.008,
          auto,
          2 ** ((pitch - root(pitch)) / 12),
        )
    }
    return z
  }
  private release(z: Voice | undefined, fast = false) {
    if (!z || z.stopped) return
    z.stopped = true
    const t = this.time
    if (fast && z.start >= t) {
      z.src.stop(t)
      return
    }
    const end = fast ? t : Math.max(t, z.start + 0.055),
      g = z.env.gain
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(end)
    else {
      const val = g.value
      g.cancelScheduledValues(end)
      g.setValueAtTime(val || z.level, end)
    }
    const tail = fast ? 0.026 : damperTail(z.pitch, end - z.start, this.pedalDepth)
    g.setTargetAtTime(0.000001, end, tail / 5.5)
    z.src.stop(end + tail)
    if (!fast && !this.sustained.has(z)) this.keyUp(z, end)
  }
  press(id: string, pitch: number, velocity = this.strength) {
    if (pitch < 21 || pitch > 108 || this.fingers.has(id)) return
    this.lastStrike = { pitch, velocity }
    const z: Finger = { pitch, started: performance.now(), epoch: this.epoch }
    this.fingers.set(id, z)
    this.update()
    if (this.midi.output) {
      z.midi = true
      this.midi.send([145, pitch, velocity])
      return
    }
    const key = sample(pitch, velocity, this.quality)
    const trigger = () => {
      if (z.epoch !== this.epoch) return
      if (this.fingers.get(id) === z) z.voice = this.voice(pitch, velocity, this.time, Infinity, 0, false)
      else if (performance.now() - z.started < 350) {
        const v = this.voice(pitch, velocity, this.time, Infinity, 0, false)
        if (v && z.deferred && this.sustain) this.sustained.add(v)
        else this.release(v)
      }
    }
    try {
      void this.enable().catch(() => this.error('浏览器未授权音频，请点按琴键重试'))
      if (this.bank.has(key) || this.reserveBank.has(root(pitch)) || this.alternative(pitch, velocity))
        trigger()
      else
        void this.load(key)
          .then(trigger)
          .catch(() => this.error('采样无法读取，请检查本地资源'))
      if (this.quality >= 5) this.effects(pitch)
    } catch {
      this.error('当前浏览器不支持 Web Audio')
    }
  }
  up(id: string, silent = false) {
    const f = this.fingers.get(id)
    if (!f) return
    this.fingers.delete(id)
    f.deferred = this.sustain
    if (f.midi) {
      if (!this.manual.includes(f.pitch)) this.midi.send([129, f.pitch, 0])
    } else if (silent) this.release(f.voice, true)
    else if (f.voice && this.sustain) {
      if (this.playing.has(f.voice)) this.sustained.add(f.voice)
      this.keyUp(f.voice, this.time, true)
    } else this.release(f.voice)
    this.update()
  }
  pedal(id: string, down: boolean) {
    const old = this.sustain
    if (down) this.pedals.add(id)
    else this.pedals.delete(id)
    if (old === this.sustain) return
    this.midi.send([177, 64, this.sustain ? 127 : 0])
    if (this.context && this.quality >= 5 && this.manualMechanical > 0 && !this.midi.output) {
      if (this.sustain) this.alternate = 1 - this.alternate
      const key = ((this.sustain ? 'pedalD' : 'pedalU') + (1 + this.alternate)) as Sample
      const gain = Math.min(0.19, 0.0025 / Math.max(0.001, info[key].rms))
      this.effect(key, this.manualMechanical * gain, this.time, false)
    }
    if (!this.sustain) {
      for (const z of this.sustained) this.release(z)
      this.sustained.clear()
    }
    this.update()
  }
  allUp() {
    this.epoch++
    this.pedals.clear()
    this.pedalDepth = 0
    this.midi.send([177, 64, 0])
    for (const k of [...this.fingers.keys()]) this.up(k, true)
    for (const z of this.sustained) this.release(z, true)
    this.sustained.clear()
    this.update()
  }
  schedule(p: number, v: number, at: number, d: number, offset: number, cut: boolean) {
    if (this.midi.output) {
      const time = performance.now() + Math.max(0, at - this.time) * 1000
      this.midi.active.set(p, time + d * 1000)
      this.midi.send([144, p, v], time)
      this.midi.send([128, p, 0], time + d * 1000 - 0.1)
    } else this.voice(p, v, at, d, offset, true, cut)
  }
  stopAuto(finished = false) {
    // At the natural end, voices already have a damper envelope and a scheduled stop.
    for (const z of this.playing) if (z.auto && (!finished || z.start >= this.time)) this.release(z, true)
    this.midi.panic()
  }
}
