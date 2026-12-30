import { importFile } from '../music/importer'
import type { Song } from '../music/model'
import wishlist from './wishlist.json'

export type LocalEntry = {
  id: string
  title: string
  name: string
  type: string
  size: number
  modified: number
  created: number
  category?: string
  link?: string
  mode: 'play' | 'score' | 'document'
  tracks: number
  duration: number
  composer: string
  enabled?: number[]
  temporary?: boolean
}
export type ImportItem = { file: File; link?: string; enabled?: number[] }
const dbName = 'xianjian.local.v1'
const emergency = new Map<string, ArrayBuffer>()
let opening: Promise<IDBDatabase> | undefined
function database() {
  if (!opening)
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(dbName, 1)
      const timeout = setTimeout(() => reject(Error('曲谱库打开超时')), 6000)
      r.onupgradeneeded = () => {
        r.result.createObjectStore('index', { keyPath: 'id' })
        r.result.createObjectStore('files')
      }
      r.onblocked = r.onerror = () => {
        clearTimeout(timeout)
        reject(Error('浏览器未开放本机存储'))
      }
      r.onsuccess = () => {
        clearTimeout(timeout)
        const db = r.result
        db.onversionchange = () => {
          db.close()
          opening = undefined
        }
        db.onclose = () => {
          opening = undefined
        }
        resolve(db)
      }
    }).catch((e) => {
      opening = undefined
      throw e
    })
  return opening
}
// Resolve writes only after both stores commit. A quota error must never look like a saved file.
async function transaction<T>(
  stores: string[],
  mode: IDBTransactionMode,
  read: (tx: IDBTransaction) => IDBRequest<T>,
) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, mode)
    tx.onabort = () => reject(tx.error || Error('写入被取消'))
    try {
      const task = read(tx)
      tx.oncomplete = () => resolve(task.result)
    } catch (e) {
      tx.abort()
      reject(e)
    }
  })
}
export const listLocal = () =>
  transaction<LocalEntry[]>(['index'], 'readonly', (t) => t.objectStore('index').getAll())
export async function localFile(e: LocalEntry) {
  const data = e.temporary
    ? emergency.get(e.id)
    : await transaction<ArrayBuffer | undefined>(['files'], 'readonly', (t) =>
        t.objectStore('files').get(e.id),
      )
  if (!data || data.byteLength !== e.size) throw Error('本机文件无法读取，请重新导入或恢复备份')
  return new File([data], e.name, { type: e.type, lastModified: e.modified })
}
export async function forget(e: LocalEntry) {
  if (e.temporary) {
    emergency.delete(e.id)
    return
  }
  await transaction(['index', 'files'], 'readwrite', (t) => {
    t.objectStore('files').delete(e.id)
    return t.objectStore('index').delete(e.id)
  })
}
export async function storeMix(e: LocalEntry, enabled: number[]) {
  if (!e.temporary)
    await transaction(['index'], 'readwrite', (t) => {
      const s = t.objectStore('index'),
        req = s.get(e.id)
      req.onsuccess = () => {
        if (req.result) s.put({ ...req.result, enabled })
      }
      return req
    })
}
const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s·._，。!！-]+/g, '')
const titles = new Map(wishlist.map(([cat, name]) => [clean(name), { name, cat }]))
function association(file: File, song?: Song, link?: string) {
  if (link) return titles.get(clean(link))
  const stem = file.name.replace(/\.[^.]+$/, '')
  const direct = titles.get(clean(stem)) || (song && titles.get(clean(song.title)))
  if (direct) return direct
  return stem
    .split(/\s*[-—_]\s*/)
    .map((x) => titles.get(clean(x)))
    .find(Boolean)
}
function assign(song: Song, entry: LocalEntry) {
  song.id = entry.id
  song.title = entry.title
  song.collectionTitle = entry.link
  return song
}
export async function reopen(entry: LocalEntry) {
  const f = await localFile(entry)
  if (entry.mode === 'document') return { entry, file: f }
  return { entry, song: assign(await importFile(f), entry) }
}
export async function saveImport({ file, link, enabled }: ImportItem) {
  const document = /\.(pdf|png|webp|jpe?g)$/i.test(file.name)
  if (!file.size) throw Error('文件为空')
  if (document && file.size > 25 * 1024 ** 2) throw Error('PDF 或图片上限为 25 MB')
  const song = document ? undefined : await importFile(file)
  const match = association(file, song, link)
  const data = await file.arrayBuffer()
  const key = globalThis.crypto?.subtle
    ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (x) =>
        x.toString(16).padStart(2, '0'),
      ).join('')
    : Date.now() + '-' + Math.random()
  const id = 'local:' + key + ':' + (match?.name || file.name)
  const entry: LocalEntry = {
    id,
    name: file.name,
    type: file.type,
    modified: file.lastModified,
    size: file.size,
    created: Date.now(),
    title: match?.name || song?.title || file.name,
    category: match?.cat,
    link: match?.name,
    mode: document ? 'document' : song?.readOnly ? 'score' : 'play',
    duration: song?.duration || 0,
    composer: song?.composer || '',
    tracks: song?.tracks.length || 0,
  }
  if (enabled?.length && enabled.every((i) => Number.isInteger(i) && i >= 0 && i < entry.tracks))
    entry.enabled = enabled
  try {
    await transaction(['index', 'files'], 'readwrite', (t) => {
      const index = t.objectStore('index'),
        old = index.get(id)
      old.onsuccess = () => {
        if (old.result?.enabled && !entry.enabled) entry.enabled = old.result.enabled
        index.put(entry)
      }
      return t.objectStore('files').put(data, id)
    })
    emergency.delete(id)
  } catch {
    entry.temporary = true
    emergency.set(id, data)
  }
  return { entry, file: document ? file : undefined, song: song ? assign(song, entry) : undefined }
}
// The backup consists of a versioned UTF-8 header followed by uncompressed original
// files. No executable data, object URLs, HTML or pre-parsed songs are restored.
const signature = 'XJ13'
export async function archive(entries: LocalEntry[]) {
  const header = new TextEncoder().encode(
    JSON.stringify(
      entries.map(({ name, size, modified, link, enabled }) => ({ name, size, modified, link, enabled })),
    ),
  )
  if (header.length > 16 * 1024 ** 2) throw Error('目录过大，请分别下载原文件')
  const length = new DataView(new ArrayBuffer(4))
  length.setUint32(0, header.length)
  const parts: BlobPart[] = [signature, length, header]
  for (const e of entries) parts.push(await localFile(e))
  return new Blob(parts, { type: 'application/octet-stream' })
}
export async function unpack(file: File): Promise<ImportItem[]> {
  const fail = () => {
    throw Error('备份损坏或版本不支持，请使用弦间的 .xjp 文件')
  }
  if (file.size < 10 || (await file.slice(0, 4).text()) !== signature) return fail()
  const n = new DataView(await file.slice(4, 8).arrayBuffer()).getUint32(0)
  if (n > 16 * 1024 ** 2 || n + 8 >= file.size) return fail()
  let records
  try {
    records = JSON.parse(await file.slice(8, 8 + n).text())
  } catch {
    return fail()
  }
  if (!Array.isArray(records) || !records.length) return fail()
  let at = n + 8
  const items: ImportItem[] = []
  for (const r of records) {
    if (
      !r ||
      typeof r.name !== 'string' ||
      !r.name ||
      r.name.length > 1024 ||
      !Number.isSafeInteger(r.size) ||
      r.size < 1 ||
      r.size > 25 * 1024 ** 2 ||
      at + r.size > file.size
    )
      return fail()
    const ext = r.name.split('.').pop().toLowerCase()
    const type =
      ext === 'pdf'
        ? 'application/pdf'
        : /^(jpg|jpeg|webp|png)$/.test(ext)
          ? 'image/' + (ext === 'jpg' ? 'jpeg' : ext)
          : 'application/octet-stream'
    const f = new File([file.slice(at, at + r.size)], r.name, {
      type,
      lastModified: Number.isFinite(r.modified) ? r.modified : 0,
    })
    items.push({
      file: f,
      link: typeof r.link === 'string' ? r.link : undefined,
      enabled: Array.isArray(r.enabled) && r.enabled.length <= 128 ? r.enabled : undefined,
    })
    at += r.size
  }
  if (at !== file.size) return fail()
  return items
}
export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
