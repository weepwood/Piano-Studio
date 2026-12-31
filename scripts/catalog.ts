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
const licenses = new Map([
  ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'],
  ['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'],
  ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
])
const ids = new Set()
const stats = editions.map((e) => {
  const sections = originals[e.id as keyof typeof originals]
  if (sections) {
    assert.equal(e.rights, 'Original')
    assert.equal(e.source, '')
    assert.equal(e.composer, '弦间原创')
  } else if (e.edition.startsWith('Mutopia Project · LilyPond A4 数字谱')) {
    // This date identifies the digital typesetting, not a historical print.
    assert.match(e.id, /^\d+$/)
    assert.equal(e.source, 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=' + e.id)
    assert.match(e.transcription, /^Mutopia-\d{4}\/\d{2}\/\d{2}-\d+ · .+ · /)
    assert(e.transcription.split(' · ')[0].endsWith('-' + e.id))
    assert(e.transcription.endsWith(' · ' + e.rights))
    if (e.rights !== 'Public Domain') {
      assert(licenses.has(e.rights), e.id)
      assert.equal(e.reference, licenses.get(e.rights))
      assert.match(e.transcription, / · © \d{4} .+ · CC BY/)
    }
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
    if (e.id === 'sixth-raindrop') {
      const source = JSON.parse(readFileSync('docs/creative/sixth-raindrop.json', 'utf8'))
      assert.equal(source.sections.length, 7)
      assert.deepEqual(
        sections,
        source.sections.map((s: { name: string; bar: number; start: number }) => ({
          name: s.name,
          bar: s.bar,
          time: s.start,
        })),
      )
      assert.ok(
        readFileSync('public/scores/sixth-raindrop.mid').equals(
          readFileSync('docs/creative/sixth-raindrop.mid'),
        ),
      )
      assert.equal(song.bars.length, 72)
      assert.equal(song.notes.length, 650)
    } else {
      assert.equal(sections.filter((x) => x.name.startsWith('副歌')).length, 2, e.id)
    }
    assert.equal(sections[0]?.bar, 1, e.id)
    for (const [i, x] of sections.entries()) {
      assert(x.name.trim() && Number.isInteger(x.bar) && x.bar <= song.bars.length)
      assert(x.bar > (sections[i - 1]?.bar ?? 0), e.id)
      assert(Math.abs(song.bars[x.bar - 1].start - x.time) < 0.001, e.id + ' ' + x.name)
    }
  }
  assert.equal(e.hands.length, song.tracks.length, e.title)
  assert(!song.warnings.length, e.title + ' ' + song.warnings.join())
  for (const n of song.notes)
    assert(n.pitch >= 21 && n.pitch <= 108 && n.end > n.at && n.at >= 0 && n.end <= song.duration)
  return {
    id: e.id,
    duration: song.duration,
    count: song.notes.length,
    measures: song.bars.length,
  }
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
