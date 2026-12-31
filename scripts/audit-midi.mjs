// Independent SMF decoder for the catalogue audit. Absolute integer ticks first,
// then integrate microseconds per quarter. Does not import the player or its fixtures.
export function decodeScore(bytes) {
  const ppq = bytes.readUInt16BE(12)
  if (bytes.toString('ascii', 0, 4) !== 'MThd' || ppq >= 32768 || !ppq || bytes.readUInt16BE(8) > 1)
    throw Error('Expected PPQ SMF format 0/1')
  let cursor = 8 + bytes.readUInt32BE(4)
  const events = [],
    names = []
  function variable() {
    let size = 0
    for (let i = 0; i < 4; i++) {
      const b = bytes[cursor++]
      size = size * 128 + (b & 127)
      if (b < 128) return size
    }
    throw Error('Invalid delta')
  }
  for (let track = 0; track < bytes.readUInt16BE(10); track++) {
    if (bytes.toString('ascii', cursor, cursor + 4) !== 'MTrk') throw Error('Bad track')
    const end = cursor + 8 + bytes.readUInt32BE(cursor + 4)
    cursor += 8
    let tick = 0,
      status
    while (cursor < end) {
      tick += variable()
      if (bytes[cursor] >= 128) status = bytes[cursor++]
      if (status === 255 || status === 240 || status === 247) {
        const tag = status === 255 ? bytes[cursor++] : -1
        const length = variable()
        const data = bytes.subarray(cursor, cursor + length)
        if (tag === 3) names[track] = data.toString().trim()
        events.push({ tick, track, tag, data })
        cursor += length
        status = undefined
      } else {
        if (!status) throw Error('Bad running status')
        const cmd = status & 240,
          channel = status & 15,
          x = bytes[cursor++],
          v = [192, 208].includes(cmd) ? 0 : bytes[cursor++]
        events.push({ tick, track, cmd, channel, x, v })
      }
    }
    if (cursor !== end) throw Error('Bad track size')
  }
  events.sort((a, b) => a.tick - b.tick)
  const orphanTicks = [],
    notes = [],
    tracks = [],
    held = new Map(),
    dampers = Array.from({ length: 16 }, () => ({ on: false, released: [] }))
  const times = new Map(),
    meters = new Map([[0, [4, 4]]]),
    keys = new Map([[0, 0]]),
    tempos = new Map([[0, 500000]]),
    printed = []
  const stats = {
    overlap: 0,
    orphan: 0,
    missing: 0,
    zeroOff: 0,
    explicitOff: 0,
    pedal: 0,
    tempo: 0,
    signature: 0,
    tonality: 0,
  }
  let last = 0,
    micros = 0,
    rate = 500000
  for (const { tick, track, tag, data, cmd, channel, x, v } of events) {
    micros += (tick - last) * rate
    last = tick
    times.set(tick, micros / (1e6 * ppq))
    if (tag === 81) {
      rate = data.readUIntBE(0, 3)
      tempos.set(tick, rate)
      stats.tempo++
    }
    if (tag === 88) {
      meters.set(tick, [data[0], 2 ** data[1]])
      stats.signature++
    }
    if (tag === 89) {
      keys.set(tick, data.readInt8(0))
      stats.tonality++
    }
    if (track === 0 && tag === 6 && /^XJ\|\d+$/.test(data.toString()))
      printed.push([tick, Number(data.toString().slice(3))])
    if (cmd === 176 && x === 64) {
      stats.pedal++
      const d = dampers[channel]
      d.on = v >= 64
      if (!d.on) for (const n of d.released.splice(0)) n.end = tick
    }
    if (cmd !== 128 && cmd !== 144) continue
    if (channel === 9 || x < 21 || x > 108) throw Error('Unexpected non-piano note')
    const k = [track, channel, x].join(':')
    if (cmd === 144 && v) {
      if (!tracks.includes(track)) tracks.push(track)
      const n = { tick, pitch: x, velocity: v, track: tracks.indexOf(track), channel }
      if (!held.has(k)) held.set(k, [])
      const queue = held.get(k)
      if (queue.length) stats.overlap++
      notes.push(n)
      queue.push(n)
    } else {
      if (cmd === 144) stats.zeroOff++
      else stats.explicitOff++
      const n = held.get(k)?.shift()
      if (!n) {
        stats.orphan++
        orphanTicks.push(tick)
        continue
      }
      n.off = n.end = tick
      if (dampers[channel].on) dampers[channel].released.push(n)
    }
  }
  stats.missing = notes.filter((n) => n.off == null).length
  for (const d of dampers) for (const n of d.released) n.end = last
  notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch)
  return {
    ppq,
    notes,
    stats,
    orphanTicks,
    tracks: tracks.map((k) => names[k] || ''),
    times,
    meters,
    keys,
    tempos,
    printed,
    last,
  }
}
