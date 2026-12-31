// The song now travels with the two ordinary score assets in every edition.
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'

const read = (file) => readFileSync('dist/' + file, 'utf8')
const id = 'sixth-raindrop'
const paths = ['mid', 'pdf'].map((ext) => 'scores/' + id + '.' + ext)
const sw = read('sw.js')
const manifest = JSON.parse(sw.match(/^const files = (.+)$/m)[1])

test('主站使用曲谱库条目，取消独立创作页及入口', () => {
  const entry = read('index.html').match(/<script type="module"[^>]+src="([^"]+)"/)
  assert.ok(entry)
  const bundle = read(entry[1])
  assert.match(bundle, /sixth-raindrop/)
  assert.match(bundle, /第六滴雨/)
  assert.match(bundle, /跳转故事段落/)
  assert.doesNotMatch(bundle, /creativeLink|creative\/sixth-raindrop\.html/)
  assert.equal(existsSync('dist/creative'), false)
  assert.ok(!manifest.some((path) => path.startsWith('creative/')))
})

test('发布版与离线清单包括第四版原始 MIDI 和双手 PDF', () => {
  for (const path of paths) {
    assert.equal(manifest.filter((file) => file === path).length, 1)
    assert.ok(readFileSync('dist/' + path).equals(readFileSync('public/' + path)))
  }
  assert.ok(readFileSync('dist/' + paths[0]).equals(readFileSync('docs/creative/' + id + '.mid')))
  assert.equal(
    readFileSync('dist/' + paths[1])
      .subarray(0, 5)
      .toString(),
    '%PDF-',
  )
})
