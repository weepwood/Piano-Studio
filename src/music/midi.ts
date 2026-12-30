import { assemble, type RawNote, type RawBar, type Track, type Tempo } from './model'
type Event = { tick: number; track: number; channel: number; op: number; x: number; y: number }
type Options = { pickup?: number; names?: string[]; hands?: ('right' | 'left' | null)[]; bpm?: number }
export function midi(bytes: Uint8Array, title: string, options: Options = {}) {
  if (bytes.length > 2097152) throw Error('MIDI 文件上限为 2 MB')
  let p = 0,
    limit = bytes.length,
    count = 0,
    out = 0,
    drums = 0,
    lastTick = 0
  const fail = (): never => {
    throw Error('MIDI 文件不完整或编码无效')
  }
  function take(n: number) {
    if (n < 0 || p + n > limit) fail()
    const old = p
    p += n
    return old
  }
  function num(n: number) {
    let val = 0,
      i = take(n)
    while (n--) val = val * 256 + bytes[i++]
    return val
  }
  function vlq() {
    let v = 0
    for (let i = 0; i < 4; i++) {
      const n = num(1)
      v = v * 128 + (n & 127)
      if (n < 128) return v
    }
    return fail()
  }
  if (num(4) !== 0x4d546864) fail()
  const len = num(4),
    type = num(2),
    tracks = num(2),
    ppq = num(2)
  if (type > 1 || !tracks || tracks > 128 || !ppq || ppq >= 32768)
    throw Error('支持 PPQ 计时、0 或 1 型的标准 MIDI 文件，最多 128 轨')
  take(len - 6)
  const keys = [{ beat: 0, fifths: 0 }]
  const printed = new Map<number, number>()
  const events: Event[] = [],
    tempo: Tempo[] = [],
    signatures = [{ beat: 0, top: 4, bottom: 4 }],
    names: string[] = []
  for (let track = 0; track < tracks; track++) {
    limit = bytes.length
    if (num(4) !== 0x4d54726b) fail()
    const size = num(4)
    limit = p + size
    if (limit > bytes.length) fail()
    let tick = 0,
      status = 0
    while (p < limit) {
      if (++count > 210000) throw Error('MIDI 事件过多')
      tick += vlq()
      lastTick = Math.max(tick, lastTick)
      let code = num(1)
      if (code === 255) {
        const tag = num(1),
          size = vlq(),
          i = take(size)
        if (tag === 81 && size === 3)
          tempo.push({
            beat: tick / ppq,
            bpm: 60000000 / ((bytes[i] << 16) + (bytes[i + 1] << 8) + bytes[i + 2]),
          })
        if (tag === 6 && size <= 12 && track === 0 && options.hands) {
          const value = new TextDecoder().decode(bytes.subarray(i, i + size))
          if (/^XJ\|\d+$/.test(value)) printed.set(tick / ppq, Number(value.slice(3)))
        }
        if (tag === 88 && size >= 2) {
          if (!bytes[i] || bytes[i + 1] > 7) fail()
          signatures.push({ beat: tick / ppq, top: bytes[i], bottom: 2 ** bytes[i + 1] })
        }
        if (tag === 89 && size === 2) {
          const fifths = bytes[i] > 127 ? bytes[i] - 256 : bytes[i]
          if (Math.abs(fifths) <= 7) keys.push({ beat: tick / ppq, fifths })
        }
        if (tag === 3 && !names[track])
          names[track] = new TextDecoder()
            .decode(bytes.subarray(i, i + Math.min(size, 96)))
            .replace(/[\x00-\x1f]/g, ' ')
            .trim()
        status = 0
        continue
      }
      if (code === 240 || code === 247) {
        take(vlq())
        status = 0
        continue
      }
      if (code >= 240) fail()
      if (code < 128) {
        if (!status) fail()
        p--
      } else status = code
      const op = status >> 4,
        channel = status & 15,
        x = num(1),
        y = op === 12 || op === 13 ? 0 : num(1)
      if (x > 127 || y > 127) fail()
      if (channel === 9) {
        if (op === 9 && y) drums++
        continue
      }
      if (op === 11 && x === 64) events.push({ tick, track, channel, op, x, y })
      else if (op === 8 || op === 9) {
        if (x < 21 || x > 108) {
          if (op === 9 && y) out++
          continue
        }
        events.push({ tick, track, channel, op, x, y })
      }
    }
  }
  const notes: RawNote[] = [],
    partMap = new Map<number, number>(),
    parts: Track[] = [],
    sustain = new Set<number>(),
    held = new Map<number, RawNote[]>()
  const tails = Array.from({ length: 16 }, () => [] as RawNote[])
  for (const { tick, channel, op, x, y, track } of events.sort((a, b) => a.tick - b.tick)) {
    const beat = tick / ppq,
      k = track * 2048 + channel * 128 + x
    if (op === 11) {
      if (y >= 64) sustain.add(channel)
      else {
        sustain.delete(channel)
        for (const n of tails[channel]) n.release = beat
        tails[channel] = []
      }
    } else if (op === 9 && y > 0) {
      if (!partMap.has(track)) {
        const id = parts.length
        partMap.set(track, id)
        parts.push({
          name: options.names?.[id] || names[track] || '音轨 ' + (id + 1),
          hand: options.hands?.[id] ?? undefined,
        })
      }
      const n = { beat, up: beat + 0.25, velocity: y, pitch: x, track: partMap.get(track)! }
      const q = held.get(k) ?? []
      if (q.length > 128) fail()
      q.push(n)
      held.set(k, q)
      notes.push(n)
    } else {
      const n = held.get(k)?.shift()
      if (n) {
        n.up = beat
        if (sustain.has(channel)) tails[channel].push(n)
      }
    }
  }
  for (const q of tails) for (const n of q) n.release = Math.max(n.up, lastTick / ppq)
  let finish = notes.reduce((t, n) => Math.max(t, n.up, n.release ?? 0), 0)
  const marks = [...printed.keys()]
  if (marks.length) finish = Math.max(finish, lastTick / ppq)
  const warnings = []
  if (out || drums) warnings.push('已过滤 ' + drums + ' 个鼓声和 ' + out + ' 个音域外音符')
  if ([...held.values()].some((a) => a.length)) warnings.push('未配对的按键按十六分音符处理')
  signatures.sort((a, b) => a.beat - b.beat)
  const bars: RawBar[] = []
  keys.sort((a, b) => a.beat - b.beat)
  let beat = 0,
    si = 0,
    ki = 0
  while (beat < finish - 1e-7) {
    if (bars.length >= 5000) throw Error('谱面超过 5000 小节')
    while (signatures[si + 1]?.beat <= beat + 1e-8) si++
    const { top, bottom } = signatures[si],
      span = !beat && options.pickup ? options.pickup : (4 * top) / bottom
    const beats = marks.length
      ? (marks[bars.length + 1] ?? finish) - beat
      : Math.min(span, finish - beat, (signatures[si + 1]?.beat ?? Infinity) - beat)
    while (keys[ki + 1]?.beat <= beat + 1e-8) ki++
    const number = printed.get(beat)
    bars.push({
      beat,
      beats,
      top,
      bottom,
      fifths: keys[ki].fifths,
      printed: number,
      pass: 1,
      index: bars.length,
    })
    beat += beats
  }
  const song = assemble(
    title,
    '本地 MIDI',
    notes,
    bars,
    options.bpm ? [{ beat: 0, bpm: options.bpm }] : tempo,
    parts,
    warnings,
  )
  return song
}
