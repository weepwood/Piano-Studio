import { Transport } from '../src/audio/transport'
import type { Piano } from '../src/audio/piano'
import { barAt } from '../src/music/model'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { library, readEdition } from '../src/library/index'
import { keywords, originalTune, pageFor, sectionsFor } from '../src/library/series'

test('曲谱库收录第十二首原创，第四版七个段落与翻页起点一致', async () => {
  const id = 'sixth-raindrop'
  const originals = library.filter(originalTune)
  assert.equal(library.length, 400)
  assert.equal(originals.length, 12)
  const entry = originals.find((e) => e.title === '第六滴雨')
  assert.ok(entry)
  assert.equal(entry.id, id)
  assert.match(keywords(entry), /开窗/)
  assert.doesNotMatch(keywords(entry), /副歌/)
  const file = readFileSync('public/scores/' + id + '.mid')
  assert.ok(file.equals(readFileSync('docs/creative/' + id + '.mid')))
  const previous = Reflect.get(globalThis, 'window')
  Reflect.set(globalThis, 'window', {
    __PIANO_FILES__: { ['scores/' + id + '.mid']: file.toString('base64') },
  })
  const song = await readEdition(entry).finally(() => {
    if (previous === undefined) Reflect.deleteProperty(globalThis, 'window')
    else Reflect.set(globalThis, 'window', previous)
  })
  assert.equal(song.id, id)
  const source = JSON.parse(readFileSync('docs/creative/' + id + '.json', 'utf8'))
  for (const [i, note] of song.notes.entries()) {
    const recorded = source.notes[i]
    assert.equal(note.hand, recorded.hand)
    assert.equal(note.pitch, recorded.midi)
    assert.equal(note.velocity, recorded.velocity)
    assert.ok(Math.abs(note.at - recorded.start) < 0.000001)
  }
  assert.equal(song.composer, '弦间原创')
  assert.equal(song.notes.length, 650)
  assert.equal(song.bars.length, 72)
  assert.deepEqual(song.warnings, [])
  const points = sectionsFor(id)!
  assert.deepEqual(
    points.map((p) => p.name),
    ['叩窗', '汇流', '两道水痕', '受阻', '越过木棱', '开窗', '檐下'],
  )
  assert.deepEqual(
    points.map((p) => p.bar),
    [1, 9, 19, 31, 41, 55, 65],
  )
  for (const p of points) assert.ok(Math.abs(p.time - song.bars[p.bar - 1].start) < 0.001)
  for (const bar of song.bars) {
    assert.equal(pageFor(id, bar.printed), Math.ceil((song.bars.indexOf(bar) + 1) / 16))
  }
})

test('七个故事段落可定位起奏，开窗支持左右手分别演奏', async () => {
  const id = 'sixth-raindrop'
  const entry = library.find((e) => e.id === id)!
  const saved = Reflect.get(globalThis, 'window')
  const pitches: number[] = []
  const piano = {
    time: 0,
    midi: {},
    async prepare() {},
    async enable() {},
    stopAuto() {},
    schedule(pitch: number) {
      pitches.push(pitch)
    },
  }
  Reflect.set(globalThis, 'window', {
    __PIANO_FILES__: {
      ['scores/' + id + '.mid']: readFileSync('public/scores/' + id + '.mid').toString('base64'),
    },
    setInterval: () => 0,
  })
  try {
    const song = await readEdition(entry)
    const transport = new Transport(piano as unknown as Piano, song)
    for (const part of sectionsFor(id)!) {
      const start = song.bars[part.bar - 1].start
      pitches.length = 0
      transport.seek(start, true)
      await new Promise<void>((done) => setImmediate(done))
      assert.ok(transport.running)
      assert.equal(barAt(song, transport.position) + 1, part.bar)
      assert.ok(pitches.length > 0, part.name)
      transport.pause()
    }
    const peak = song.bars[54].start
    for (const hand of ['left', 'right']) {
      pitches.length = 0
      transport.select([song.tracks.findIndex((track) => track.hand === hand)])
      transport.seek(peak, false)
      await transport.play()
      assert.deepEqual(
        pitches,
        song.notes.filter((n) => n.hand === hand && n.at >= peak && n.at < peak + 0.25).map((n) => n.pitch),
      )
      assert.ok(pitches.length > 0)
      transport.pause()
    }
  } finally {
    if (saved === undefined) Reflect.deleteProperty(globalThis, 'window')
    else Reflect.set(globalThis, 'window', saved)
  }
})
