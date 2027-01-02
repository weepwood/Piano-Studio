import type { PDFDocumentProxy } from 'pdfjs-dist'

// At most three 2100 × 2969 pages or two at the Reader's 2900 × 3500 limit.
const maxBytes = 80 * 1024 * 1024
const maxPages = 4
type Source = string | symbol // Built-in path or a fresh token for a local document.
type View = { width: number; dpr: number; theme: string }
type Snapshot = { source: Source; key: string; canvas: HTMLCanvasElement; bytes: number }
type PageRequest = {
  pdf: Pick<PDFDocumentProxy, 'getPage' | 'fingerprints'>
  source: Source
  page: number
  scale: number
  canvas: HTMLCanvasElement
  view: () => View
  signal: AbortSignal
}

function copy(from: HTMLCanvasElement, to: HTMLCanvasElement) {
  // PDF.js restores the context on completion/cancel. The opaque page covers
  // every pixel, so don't reallocate the backing buffer on equal-size turns.
  if (from.getContext('2d')?.isContextLost?.()) throw Error('Canvas lost')
  if (to.width !== from.width) to.width = from.width
  if (to.height !== from.height) to.height = from.height
  const context = to.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!context || context.isContextLost?.()) throw Error('Canvas unavailable')
  context.drawImage(from, 0, 0)
}

export class PdfPageCache {
  private readonly pages: Snapshot[] = [] // Oldest first. Never retain a File, worker or PDF proxy.
  private bytes = 0

  constructor(private readonly createCanvas = () => document.createElement('canvas')) {}

  private remove(index: number) {
    const [entry] = this.pages.splice(index, 1)
    this.bytes -= entry.bytes
    entry.canvas.width = entry.canvas.height = 0
  }

  forget(source: Source) {
    for (let i = this.pages.length - 1; i >= 0; i--) if (this.pages[i].source === source) this.remove(i)
  }

  private restore(source: Source, key: string, canvas: HTMLCanvasElement) {
    const i = this.pages.findIndex((entry) => entry.source === source && entry.key === key)
    if (i < 0) return false
    const entry = this.pages[i]
    try {
      copy(entry.canvas, canvas)
    } catch {
      this.remove(i)
      return false
    }
    this.pages.splice(i, 1)
    this.pages.push(entry)
    return true
  }

  private save(source: Source, key: string, canvas: HTMLCanvasElement) {
    const bytes = canvas.width * canvas.height * 4
    if (!bytes || bytes > maxBytes) return
    const previous = this.pages.findIndex((entry) => entry.source === source && entry.key === key)
    if (previous >= 0) this.remove(previous)
    while (this.pages.length >= maxPages || this.bytes + bytes > maxBytes) this.remove(0)
    try {
      const snapshot = this.createCanvas()
      copy(canvas, snapshot)
      this.pages.push({ source, key, canvas: snapshot, bytes })
      this.bytes += bytes
    } catch {
      // A failed allocation must not hide an otherwise successfully rendered page.
    }
  }

  async render({ pdf, source, page, scale, canvas, view, signal }: PageRequest) {
    if (signal.aborted) return
    const key = ({ width, dpr, theme }: View) =>
      JSON.stringify([pdf.fingerprints, page, scale, width, dpr, theme])
    if (this.pages.length && this.restore(source, key(view()), canvas)) return

    const p = await pdf.getPage(page)
    if (signal.aborted) return
    // Read the layout again after getPage, just as on the original uncached path.
    const current = view()
    const basic = p.getViewport({ scale: 1 })
    const factor = Math.min(
      2900 / basic.width,
      3500 / basic.height,
      (Math.max(600, current.width - 22) * scale * 1.75) / basic.width,
    )
    const viewport = p.getViewport({ scale: factor })
    canvas.width = viewport.width
    canvas.height = viewport.height
    const task = p.render({ canvas, viewport })
    const stop = () => task.cancel()
    signal.addEventListener('abort', stop, { once: true })
    try {
      await task.promise
      if (!signal.aborted) this.save(source, key(current), canvas)
    } finally {
      signal.removeEventListener('abort', stop)
    }
  }
}
