import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const scope = 'https://example.invalid/piano/'
const files = ['index.html', ...Array.from({ length: 11 }, (_, i) => 'audio/' + i)]
const worker = readFileSync('scripts/sw.template.js', 'utf8').replace('__FILES__', JSON.stringify(files))

function setup() {
  const db = new Map<string, Map<string, string>>()
  const network = { generation: 'first', fail: false, failPointer: false }
  const caches = {
    has: async (name: string) => db.has(name),
    keys: async () => [...db.keys()],
    delete: async (name: string) => db.delete(name),
    match: async (url: string, options: { cacheName: string }) => {
      const data = db.get(options.cacheName)?.get(url)
      return data && new Response(data)
    },
    open: async (name: string) => {
      const entries = db.get(name) ?? new Map<string, string>()
      db.set(name, entries)
      return {
        keys: async () => [...entries.keys()].map((url) => new Request(url)),
        addAll: async (requests: Request[]) => {
          if (network.fail && requests.length < 8) throw Error('second batch')
          for (const req of requests) entries.set(req.url, network.generation)
        },
        put: async (url: string, body: Response) => {
          if (network.failPointer) throw Error('quota')
          entries.set(url, await body.text())
        },
      }
    },
  }
  function start(version = 'v1') {
    const events: Record<string, (event: object) => void> = {}
    runInNewContext(worker.replace('__VERSION__', JSON.stringify(version)), {
      self: {
        registration: { scope },
        clients: { claim: async () => {} },
        addEventListener: (name: string, handler: (event: object) => void) => (events[name] = handler),
      },
      URL,
      Request,
      Response,
      caches,
      fetch: async () => {
        throw Error('offline')
      },
    })
    return {
      async activate() {
        let job
        events.activate({
          waitUntil: (result: Promise<void>) => (job = result),
        })
        await job
      },
      async action(data = 'store') {
        let job,
          msg = ''
        events.message({
          data,
          ports: [{ postMessage: (value: string) => (msg = value) }],
          waitUntil: (result: Promise<void>) => (job = result),
        })
        await job
        return msg
      },
      async readAll(expected: string) {
        for (const path of ['', ...files]) {
          let result: Promise<Response> | undefined
          events.fetch({
            request: new Request(scope + path),
            respondWith: (value: Promise<Response>) => (result = value),
          })
          assert.ok(result)
          assert.equal(await (await result).text(), expected)
        }
      },
    }
  }
  return { ...start(), start, network, db }
}

test('首次保存完整后，重启 SW 可从离线缓存读取全部资源', async () => {
  const s = setup()
  assert.match(await s.action(), /保存完成/)
  await s.start().readAll('first')
})
test('重复保存成功才切换缓存，清除操作只清理本项目', async () => {
  const s = setup()
  s.db.set('other-site', new Map())
  await s.action()
  s.network.generation = 'second'
  assert.match(await s.action(), /保存完成/)
  await s.readAll('second')
  assert.equal(s.db.size, 3)
  assert.match(await s.action('clear'), /已清除/)
  assert.deepEqual([...s.db.keys()], ['other-site'])
})
test('同版第二批下载失败保留旧缓存，重启后仍是完整旧版', async () => {
  const s = setup()
  await s.action()
  s.network.generation = 'partial'
  s.network.fail = true
  assert.match(await s.action(), /已保留上次完整/)
  await s.readAll('first')
  await s.start().readAll('first')
})
test('保存失败后可重试，只有完整新内容对读者可见', async () => {
  const s = setup()
  await s.action()
  s.network.fail = true
  await s.action()
  s.network.fail = false
  s.network.generation = 'retry'
  assert.match(await s.action(), /保存完成/)
  await s.start().readAll('retry')
})
test('提交指针失败保持原版本，跨版激活不会提前删除旧缓存', async () => {
  const s = setup()
  await s.action()
  const newer = s.start('v2')
  await newer.activate()
  s.network.failPointer = true
  assert.match(await newer.action(), /保存失败/)
  await s.start().readAll('first')
  s.network.failPointer = false
  s.network.generation = 'new'
  await newer.action()
  await s.start('v2').readAll('new')
  assert.equal(s.db.size, 2)
})

test('首次保存中断时不发布残缺资源，恢复后可重新保存', async () => {
  const s = setup()
  s.network.fail = true
  const result = await s.action()
  assert.match(result, /保存失败/)
  assert.doesNotMatch(result, /已保留/)
  assert.equal(s.db.size, 0)
  s.network.fail = false
  assert.match(await s.action(), /保存完成/)
  await s.readAll('first')
})

test('旧版完整单缓存可接管，标记写入失败时仍可读，成功后才清理', async () => {
  const s = setup()
  const legacy = 'xianjian-1:' + scope + '@v1'
  s.db.set(legacy, new Map(files.map((file) => [scope + file, 'legacy'])))
  await s.readAll('legacy')
  s.network.failPointer = true
  assert.match(await s.action(), /已保留上次完整/)
  await s.start().readAll('legacy')
  s.network.failPointer = false
  assert.match(await s.action(), /保存完成/)
  assert.equal(s.db.has(legacy), false)
  await s.start().readAll('first')
})
