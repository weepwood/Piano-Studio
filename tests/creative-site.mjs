// Exercise the actual Pages artifact after Vite and the offline packer have finished.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const page = 'creative/sixth-raindrop.html'
const root = 'https://example.invalid/Piano-Studio/'
const read = (file) => readFileSync('dist/' + file, 'utf8')
const creative = read(page)

test('主站入口和返回链接在 Pages 子目录中往返', () => {
  const entry = read('index.html').match(/<script type="module"[^>]+src="([^"]+)"/)
  assert.ok(entry)
  const bundle = read(entry[1])
  assert.match(bundle, /原创 · /)
  assert.match(bundle, /第六滴雨/)
  const link = bundle.match(/href:\s*["'`](\.\/creative\/sixth-raindrop\.html)["'`]/)
  assert.ok(link, '主站脚本缺少原创入口')
  const back = creative.match(/<a id="home" href="([^"]+)" hidden>/)
  assert.ok(back)
  for (const base of [root, new URL('/', root).href]) {
    const target = new URL(link[1], new URL('index.html', base))
    assert.equal(target.href, base + page)
    assert.equal(new URL(back[1], target).href, base)
  }
})

test('线上创作页和生成页逐字节相同，内嵌演奏数据与 JSON 一致', () => {
  assert.ok(readFileSync('dist/' + page).equals(readFileSync('docs/' + page)))
  const embedded = creative.match(/<script type="application\/json" id="music">([\s\S]+?)<\/script>/)
  assert.ok(embedded)
  const score = JSON.parse(embedded[1])
  assert.deepEqual(score, JSON.parse(readFileSync('docs/creative/sixth-raindrop.json', 'utf8')))
  assert.equal(score.notes.length, 650)
  assert.equal(score.bars.length, 72)
  assert.equal(score.sections.length, 7)
  assert.doesNotMatch(creative, /\b(?:src|srcset|poster)=|@import|url\s*\(|\bfetch\s*\(|https?:\/\//i)
})

test('构建出的 SW 离线保存后可从缓存读取作品页并返回主页', async () => {
  const listeners = {}
  const saved = new Set()
  const cache = {
    addAll: async (requests) => requests.forEach((req) => saved.add(req.url)),
  }
  runInNewContext(read('sw.js'), {
    self: {
      registration: { scope: root },
      addEventListener: (event, fn) => (listeners[event] = fn),
    },
    caches: {
      open: async () => cache,
      match: async (url) => (saved.has(url) ? url : undefined),
    },
    fetch: () => assert.fail('离线回放不应发起网络请求'),
    URL,
    Request,
  })
  let task
  listeners.message({
    data: 'store',
    ports: [{ postMessage() {} }],
    waitUntil: (result) => (task = result),
  })
  await task
  for (const path of [page, '']) {
    let response
    listeners.fetch({
      request: new Request(root + path),
      respondWith: (result) => (response = result),
    })
    assert.equal(await response, root + (path || 'index.html'))
  }
})
