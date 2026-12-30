import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Transport } from '../src/audio/transport'
import { type Piano } from '../src/audio/piano'
import { library } from '../src/library/index'
import { midi } from '../src/music/midi'
import { prelude } from '../src/music/prelude'
import { placement } from '../src/music/notation'

test('曲库逐首跑完整调度，核对起音、演奏次序、音高与时长', async () => {
  const undo = Reflect.get(globalThis, 'window')
  let advance = () => {}
  Reflect.set(globalThis, 'window', {
    setInterval: (f: () => void) => {
      advance = f
      return 0
    },
  })
  let total = 0
  try {
    for (const entry of library) {
      const song =
        entry.id === '846'
          ? prelude()
          : midi(readFileSync('public/scores/' + entry.id + '.mid'), entry.title, {
              hands: entry.hands.split('').map((x) => (x === 'l' ? 'left' : 'right')),
              pickup: entry.pickup,
            })
      song.id = entry.id
      let i = 0
      const engine = {
        time: 0,
        midi: {},
        stopAuto() {},
        async prepare() {},
        async enable() {},
        schedule(pitch: number, v: number, at: number, duration: number) {
          const expected = song.notes[i++]
          assert(expected, entry.title)
          assert.equal(pitch, expected.pitch, entry.title)
          assert(Math.abs(at - 0.045 - expected.at) < 0.000001, entry.title)
          assert(Math.abs(duration - expected.end + expected.at) < 0.000001, entry.title)
          assert(v >= 1 && v <= 127)
          const { row, acc } = placement(expected, song.bars[expected.bar].fifths)
          const implied = (Math.floor(row / 7) + 1) * 12 + [0, 2, 4, 5, 7, 9, 11][row % 7] + acc
          assert.equal(implied, pitch, entry.title)
        },
      }
      const t = new Transport(engine as unknown as Piano, song)
      await t.play()
      for (let step = 1; step <= (song.duration + 0.2) * 40 && t.running; step++) {
        engine.time = step / 40
        advance()
      }
      assert.equal(t.running, false, entry.title)
      assert.equal(i, entry.count, entry.title)
      assert.equal(t.position, entry.duration, entry.title)
      total += i
    }
    console.log(library.length + ' 个版本完成模拟，核对 ' + total + ' 个音符')
  } finally {
    Reflect.set(globalThis, 'window', undo)
  }
})
