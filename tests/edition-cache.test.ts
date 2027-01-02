import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Piano } from '../src/audio/piano'
import { Transport } from '../src/audio/transport'
import { library, readEdition } from '../src/library'
import { shapeDynamics } from '../src/music/dynamics'

test('内置曲目合并并发读取，重开不沿用练习状态，最近四首按访问顺序淘汰，失败可重试', async () => {
  const [a, b, c, d, e] = ['1727', '471', '1590', '1687', '1959'].map((id) =>
    library.find((entry) => entry.id === id)!,
  )
  const previous = Reflect.get(globalThis, 'window')
  const reads = new Map<string, number>()
  let fail = false
  const files = new Proxy(
    {},
    {
      get(_, path: string) {
        reads.set(path, (reads.get(path) ?? 0) + 1)
        if (fail) throw Error('读取中断')
        return readFileSync('public/' + path).toString('base64')
      },
    },
  )
  Reflect.set(globalThis, 'window', { __PIANO_FILES__: files })
  try {
    const [first, concurrent] = await Promise.all([readEdition(a), readEdition(a)])
    assert.equal(concurrent, first)
    assert.equal(reads.get('scores/1727.mid'), 1)
    const original = structuredClone(first)
    const t = new Transport({ time: 0, stopAuto() {} } as unknown as Piano, first)
    const levels = Reflect.get(t, 'levels')
    assert.ok(levels instanceof Uint8Array)
    t.setSpeed(1.5)
    t.setLoop(true, { a: 1, b: 2 })
    t.muted.add(0)
    const second = await readEdition(b)
    t.change(second)
    await readEdition(c)
    await readEdition(d)
    t.change(await readEdition(a))
    assert.equal(t.song, first)
    assert.deepEqual(t.song, original)
    assert.equal(Reflect.get(t, 'levels'), levels)
    assert.deepEqual(levels, shapeDynamics(original))
    assert.deepEqual([t.position, t.speed, t.loop, t.section, t.muted.size], [0, 1.5, false, undefined, 0])
    await readEdition(e)
    assert.equal(await readEdition(a), first)
    const reloaded = await readEdition(b)
    assert.notEqual(reloaded, second)
    assert.deepEqual(reloaded, second)
    assert.equal(reads.get('scores/471.mid'), 2)

    // A different edition object can carry a different title or hand mapping.
    const variant = { ...a, title: '测试版本' }
    fail = true
    await assert.rejects(readEdition(variant), /读取中断/)
    fail = false
    assert.equal((await readEdition(variant)).title, variant.title)
    assert.equal(await readEdition(a), first)
    assert.equal(reads.get('scores/1727.mid'), 3)
  } finally {
    if (previous === undefined) Reflect.deleteProperty(globalThis, 'window')
    else Reflect.set(globalThis, 'window', previous)
  }
})
