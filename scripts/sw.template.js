// A completed snapshot stays readable while its replacement downloads.
// The pointer is one atomic Cache.put; a partial slot is never published.
const scope = self.registration.scope
const prefix = 'xianjian-1:' + scope + '@'
const cacheKey = prefix + __VERSION__
const files = __FILES__
const urls = new Set(files.map((f) => new URL(f, scope).href))
const index = new URL('index.html', scope).href
const state = cacheKey + ':state'
const marker = new URL('.offline-active', scope).href
const slots = [cacheKey + ':a', cacheKey + ':b']
let current
async function active() {
  const pointer = await caches.match(marker, { cacheName: state })
  const name = pointer && (await pointer.text())
  if (slots.includes(name)) return name
  // Recognize a complete snapshot made by the previous single-cache worker.
  if (await caches.has(cacheKey)) {
    const keys = await (await caches.open(cacheKey)).keys()
    const saved = new Set(keys.map((request) => request.url))
    if ([...urls].every((url) => saved.has(url))) return cacheKey
  }
  return null
}
function selected() {
  return (current ??= active())
}
async function removeOld(keep = []) {
  for (const name of await caches.keys())
    if (name.startsWith(prefix) && !keep.includes(name)) await caches.delete(name)
}
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const key = req.url === scope ? index : req.url
  if (urls.has(key))
    event.respondWith(
      (async () => {
        const name = await selected().catch(() => null)
        const hit = name && (await caches.match(key, { cacheName: name }))
        if (hit) return hit
        const latest = await selected().catch(() => null)
        if (latest && name !== latest) {
          const replacement = await caches.match(key, { cacheName: latest })
          if (replacement) return replacement
        }
        return fetch(req)
      })(),
    )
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
      let previous, target
      try {
        if (event.data === 'clear') {
          current = undefined
          await removeOld()
          current = Promise.resolve(null)
          port.postMessage('离线缓存已清除')
          return
        }
        previous = await selected()
        target = previous === slots[0] ? slots[1] : slots[0]
        await caches.delete(target)
        const cache = await caches.open(target)
        for (let i = 0; i < files.length; i += 8) {
          await cache.addAll(
            files.slice(i, i + 8).map((f) => new Request(new URL(f, scope), { cache: 'reload' })),
          )
          port.postMessage('正在离线保存 ' + Math.min(i + 8, files.length) + ' / ' + files.length)
        }
        const completed = new Set((await cache.keys()).map((req) => req.url))
        if ([...urls].some((url) => !completed.has(url))) throw Error('离线文件不完整')
        await (await caches.open(state)).put(marker, new Response(target))
        const committed = target
        current = Promise.resolve(committed)
        target = undefined
        // A cleanup error cannot undo a successful commit.
        await removeOld([state, committed]).catch(() => {})
        port.postMessage('离线保存完成，可断网打开本页')
      } catch {
        if (target) await caches.delete(target).catch(() => {})
        current = undefined
        port.postMessage(
          event.data === 'clear'
            ? '清除离线缓存失败，请重试'
            : previous
              ? '保存失败，已保留上次完整离线版本。请检查剩余空间和网络后重试'
              : '保存失败，请检查剩余空间和网络后重试',
        )
      } finally {
        busy = false
      }
    })(),
  )
})
