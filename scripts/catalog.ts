import attacks from './attacks.json'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import originals from '../src/library/originals.json'
import editions from '../src/library/editions.json'
import samples from '../src/audio/samples.json'
import { midi } from '../src/music/midi'
import { prelude } from '../src/music/prelude'
import assert from 'node:assert/strict'
function verify(path: string, hash: string) {
  const bytes = readFileSync('public/' + path)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, path)
  return bytes
}
for (const [name, entry] of Object.entries(samples)) verify('keys/' + name + '.mp3', entry.sha256)
assert.equal(readdirSync('public/keys').filter((f) => f.endsWith('.mp3')).length, Object.keys(samples).length)
assert.equal(
  readdirSync('public/scores').filter((f) => /\.(mid|pdf)$/.test(f)).length,
  editions.length * 2 - 1,
)
assert.equal(Object.keys(attacks).length, 30)
for (const [file, hash] of Object.entries(attacks)) verify('attacks/' + file, hash)
const ids = new Set()
const stats = editions.map((e) => {
  const sections = originals[e.id as keyof typeof originals]
  if (sections) {
    assert.equal(e.rights, 'Original')
    assert.equal(e.source, '')
    assert.equal(e.composer, '弦间原创')
  } else {
    assert.equal(e.rights, 'Public Domain')
    assert(/\b1(8\d\d|9[012]\d)|19th [Cc]entury/.test(e.edition), e.id)
  }
  assert(!ids.has(e.id))
  ids.add(e.id)
  assert(
    verify('scores/' + e.id + '.pdf', e.pdfHash)
      .subarray(0, 5)
      .toString() === '%PDF-',
  )
  const song =
    e.id === '846'
      ? prelude()
      : midi(verify('scores/' + e.id + '.mid', e.midHash!), e.title, {
          pickup: e.pickup,
          hands: e.hands.split('').map((h) => (h === 'r' ? 'right' : 'left')),
        })
  if (sections) {
    assert.equal(sections.filter((x) => x.name.startsWith('副歌')).length, 2)
    for (const x of sections)
      assert(Math.abs(song.bars[x.bar - 1].start - x.time) < 0.001, e.id + ' ' + x.name)
  }
  assert.equal(e.hands.length, song.tracks.length, e.title)
  assert(!song.warnings.length, e.title + ' ' + song.warnings.join())
  for (const n of song.notes)
    assert(n.pitch >= 21 && n.pitch <= 108 && n.end > n.at && n.at >= 0 && n.end <= song.duration)
  return { id: e.id, duration: song.duration, count: song.notes.length, measures: song.bars.length }
})
for (const id of Object.keys(originals)) assert(ids.has(id), id)
writeFileSync('src/library/stats.json', JSON.stringify(stats, null, 2) + '\n')
console.log(
  ids.size,
  '首 / 乐章，',
  stats.reduce((s, x) => s + x.count, 0),
  '次起音，',
  Object.keys(samples).length,
  '个采样',
)
