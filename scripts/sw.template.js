// Each build owns a cache scoped to its install location. A new worker
// only takes over after older windows close to avoid mixing asset versions.
const scope = self.registration.scope
const prefix = 'xianjian-1:' + scope + '@'
const cacheKey = prefix + __VERSION__
const files = __FILES__
const urls = new Set(files.map((f) => new URL(f, scope).href))
const index = new URL('index.html', scope).href
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheKey) await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const key = req.url === scope ? index : req.url
  if (urls.has(key))
    event.respondWith(caches.match(key, { cacheName: cacheKey }).then((hit) => hit || fetch(req)))
})
let busy = false
self.addEventListener('message', (event) => {
  const port = event.ports[0]
  if (!port || !['store', 'clear'].includes(event.data)) return
  event.waitUntil(
    (async () => {
      if (busy) {
        port.postMessage('离线任务正在执行中')
        return
      }
      busy = true
      try {
        if (event.data === 'clear') {
          await caches.delete(cacheKey)
          port.postMessage('离线缓存已清除')
          return
        }
        const cache = await caches.open(cacheKey)
        for (let i = 0; i < files.length; i += 8) {
          await cache.addAll(
            files.slice(i, i + 8).map((f) => new Request(new URL(f, scope), { cache: 'reload' })),
          )
          port.postMessage('正在离线保存 ' + Math.min(i + 8, files.length) + ' / ' + files.length)
        }
        port.postMessage('离线保存完成，可断网打开本页')
      } catch {
        await caches.delete(cacheKey)
        port.postMessage('保存失败，请检查剩余空间和网络后重试')
      } finally {
        busy = false
      }
    })(),
  )
})
