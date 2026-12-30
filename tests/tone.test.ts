import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cutoff,
  defaultMechanics,
  prepareKey,
  readMechanics,
  releaseGain,
  stereoRms,
  stretch,
} from '../src/audio/acoustics'

test('自动演奏与手弹机械声独立，旧偏好不会重新打开自动松键声', () => {
  assert.deepEqual(defaultMechanics, { autoMechanical: 0, manualMechanical: 0.08 })
  assert.deepEqual(readMechanics({ mechanical: 0.65 }), defaultMechanics)
  assert.deepEqual(readMechanics({ mechanical: 0 }), { autoMechanical: 0, manualMechanical: 0 })
  assert.deepEqual(readMechanics({ mechanical: 0.03 }), { autoMechanical: 0, manualMechanical: 0.03 })
  assert.deepEqual(readMechanics({ manualMechanical: 0.23, autoMechanical: 0.04 }), {
    manualMechanical: 0.23,
    autoMechanical: 0.04,
  })
  assert.deepEqual(readMechanics({ manualMechanical: NaN, autoMechanical: -2 }), defaultMechanics)
})
test('弱奏松键声随实际琴声减弱，采样音量大时自动降低增益', () => {
  for (const rms of [0.002, 0.01, 0.05, 0.1]) {
    for (const noise of [0.006, 0.08, 0.4]) {
      assert.equal(releaseGain(0, rms, noise), 0)
      const level = releaseGain(defaultMechanics.manualMechanical, rms, noise) * noise
      assert(level > 0 && level < 0.023 * rms && level < 0.00113)
    }
  }
})
test('左右声道相位相反时，琴声的双声道功率仍能正确测量', () => {
  const channels = [new Float32Array(32000).fill(0.25), new Float32Array(32000).fill(-0.25)]
  const sound = {
    sampleRate: 32000,
    numberOfChannels: 2,
    length: 32000,
    getChannelData: (i: number) => channels[i],
  }
  assert.equal(stereoRms(sound), 0.25)
  assert.equal(prepareKey(sound, 60, 0.02), 0.25)
  assert.equal(stereoRms(sound, 2), 0)
  assert.equal(prepareKey(sound, 72, 0.02), 0.25)
  assert.equal(channels[0][8], 0)
  assert.equal(channels[0][9], 0.25)
  assert.equal(channels[1][8], -0.25)
})
test('各音区的低频滤波均保留基频，机械声通道单独滤波', () => {
  assert(cutoff(0) > 125)
  for (let pitch = 21; pitch <= 108; pitch++) {
    const hz = 440 * 2 ** ((pitch - 69 + stretch(pitch) / 100) / 12)
    assert(cutoff(pitch) > 0 && cutoff(pitch) < 0.53 * hz)
    if (pitch > 21) assert(cutoff(pitch) >= cutoff(pitch - 1))
  }
})
