import { clamp } from '../music/model'

export const defaultMechanics = { manualMechanical: 0.08, autoMechanical: 0 }

export function readMechanics(saved: {
  mechanical?: number
  manualMechanical?: number
  autoMechanical?: number
}) {
  const mix = (value: number | undefined, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? clamp(value, 0, 1) : fallback
  // Keep older silent preferences, but never carry a loud shared setting into autoplay.
  const manual = Math.min(defaultMechanics.manualMechanical, mix(saved.mechanical, 1))
  return {
    manualMechanical: mix(saved.manualMechanical, manual),
    autoMechanical: mix(saved.autoMechanical, defaultMechanics.autoMechanical),
  }
}

type Decoded = Pick<AudioBuffer, 'sampleRate' | 'numberOfChannels' | 'length' | 'getChannelData'>

// Calibrate once per decoded buffer. Use a shorter measurement window as the
// strings get shorter: a long stretch of near-silence would amplify their attack.
export function stereoRms(buffer: Decoded, onset = 0, root = 0) {
  const start = Math.max(0, Math.floor(onset * buffer.sampleRate))
  const window = 0.36 - 0.27 * clamp((root - 78) / 30, 0, 1)
  const end = Math.min(buffer.length, start + Math.round(buffer.sampleRate * window))
  if (start >= end) return 0
  let power = 0
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const samples = buffer.getChannelData(ch)
    for (let i = start; i < end; i++) power += samples[i] * samples[i]
  }
  return Math.sqrt(power / ((end - start) * buffer.numberOfChannels))
}

// The C5 microphones partially cancel when folded down to one speaker.
// Time-align the left channel by 0.29 ms on the decoded copy only.
export function prepareKey(buffer: Decoded, root: number, onset: number) {
  if (root === 72 && buffer.numberOfChannels === 2) {
    const left = buffer.getChannelData(0)
    const delay = Math.round(0.00029 * buffer.sampleRate)
    left.copyWithin(delay, 0)
    left.fill(0, 0, delay)
  }
  if (buffer.numberOfChannels === 2) {
    const left = buffer.getChannelData(0),
      right = buffer.getChannelData(1)
    const n = Math.min(buffer.length, Math.round(0.3 * buffer.sampleRate))
    let l = 0,
      r = 0
    for (let i = 0; i < n; i++) {
      l += left[i] * left[i]
      r += right[i] * right[i]
    }
    // Keep the natural pan, gently trim only large microphone imbalances.
    if (Math.max(l, r) > Math.min(l, r) * 3.16) {
      const channel = l > r ? left : right
      const gain = Math.max(0.56, ((3.16 * Math.min(l, r)) / Math.max(l, r)) ** 0.25)
      for (let i = 0; i < channel.length; i++) channel[i] *= gain
    }
  }
  return stereoRms(buffer, onset, root)
}

// Keep the cutoff below the lowest string in each group. Zero denotes
// mechanism recordings, which have no musical fundamental to preserve.
export function cutoff(pitch: number) {
  if (!pitch) return 160
  if (pitch < 41) return 14
  if (pitch < 58) return 31
  if (pitch < 75) return 70
  if (pitch < 87) return 150
  if (pitch < 98) return 295
  return 500
}

export function releaseGain(mix: number, noteRms: number, returnRms: number) {
  return (mix * Math.min(0.014, 0.28 * noteRms)) / Math.max(0.04, returnRms)
}

export const colors = {
  concert: { name: '音乐厅', detail: '开阔 · 均衡', bass: 1.2, treble: 0.45, air: 0.19 },
  mellow: { name: '夜曲', detail: '温润 · 柔和', bass: 1.65, treble: -4.8, air: 0.24 },
  clear: { name: '录音室', detail: '清晰 · 明亮', bass: -0.65, treble: 2.3, air: 0.065 },
}
export type Color = keyof typeof colors

// Above the damper rail, a real piano leaves its shortest strings free to ring.
// At lower pitches the felt stops the strings progressively after key release.
export function damperTail(pitch: number, hold: number, half = 0) {
  if (!pitch) return 0.06
  if (pitch >= 88) return 3.7
  const bass = clamp((71 - pitch) / 48, 0, 1)
  return (0.205 + 0.37 * bass + 0.07 * Math.exp(-Math.min(hold, 5) * 3)) * (1 + half * 3.1)
}
export function amplitude(pitch: number, v: number, rms: number) {
  const force = clamp(v / 127, 0.008, 1)
  const weight = 1 - 0.15 * Math.max(0, (40 - pitch) / 19) - 0.09 * Math.max(0, (pitch - 82) / 26)
  return clamp(((0.0037 + 0.093 * force ** 1.56) * weight) / Math.max(0.0012, rms), 0.013, 3.2)
}

// Eight short reflections per channel followed by a diffuse, frequency-damped tail.
// Seed the scattering pattern so that the same preset sounds consistent on reload.
export function chamber(c: AudioContext) {
  const ir = c.createBuffer(2, Math.round(c.sampleRate * 2.7), c.sampleRate)
  let rand = 72812
  for (let side = 0; side < 2; side++) {
    const x = ir.getChannelData(side)
    let low = 0
    for (let i = 0; i < x.length; i++) {
      const t = i / c.sampleRate
      rand = (Math.imul(rand, 1664525) + 1013904223) >>> 0
      const noise = rand / 2147483648 - 1
      low += 0.22 * (noise - low)
      x[i] = (low + 0.35 * noise * Math.exp(-6 * t)) * Math.exp(-3.25 * t) * clamp((t - 0.021) / 0.044, 0, 1)
    }
    const times = side
      ? [0.015, 0.021, 0.027, 0.038, 0.049, 0.055, 0.075, 0.09]
      : [0.012, 0.024, 0.032, 0.041, 0.045, 0.059, 0.069, 0.083]
    times.forEach((t, i) => {
      x[Math.floor(t * c.sampleRate)] += ((i % 3 === 1 ? -1 : 1) * 6) / (1 + i * 0.35)
    })
  }
  return ir
}

// A4 remains the reference. Keep the gradual stretch but remove jumps between
// adjacent sample zones and between the velocity layers of the same string.
export function stretch(pitch: number) {
  const a = pitch - 69
  return a < 0 ? -21 * (a / 48) ** 2 : 31 * (a / 39) ** 2
}
export function playbackRatio(pitch: number, source: number, measuredCents: number) {
  return 2 ** ((100 * (pitch - source) + stretch(pitch) - measuredCents) / 1200)
}
