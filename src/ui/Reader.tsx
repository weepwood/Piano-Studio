import { useEffect, useState, useRef } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, Download } from 'lucide-react'
import { bytes, jsFile, portable } from '../assets'
import { PdfPageCache } from './pdfPages'
import { XmlScoreCache } from './xmlScores'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
export type DocumentData = { name: string; file?: File; pdf?: string; xml?: string; page?: number }
const pages = new PdfPageCache()
const scores = new XmlScoreCache()
let lib: Promise<typeof import('pdfjs-dist')> | undefined
class BinaryDataFactory {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    if (kind !== 'wasmUrl' || !['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm'].includes(filename))
      throw Error('缺少 PDF 字体或图像解码器')
    return bytes('vendor/' + filename)
  }
}
async function pdfLib() {
  if (!lib)
    lib = (async () => {
      const path = await jsFile('pdf.min.mjs')
      const pdf = (await import(/* @vite-ignore */ path)) as typeof import('pdfjs-dist')
      const worker = await jsFile('pdf.worker.min.mjs')
      pdf.GlobalWorkerOptions.workerSrc = worker
      // file:// implementations can reject a nested module worker. Register the
      // local worker module with PDF.js directly for the single-file build.
      if (portable) await import(/* @vite-ignore */ worker)
      return pdf
    })().catch((err) => {
      lib = undefined
      throw err
    })
  return lib
}
let loaded: Promise<void> | undefined
async function getXml() {
  if (!loaded)
    loaded = jsFile('osmd.js').then(
      (url) =>
        new Promise<void>((resolve, reject) => {
          const script = document.createElement('script')
          script.onload = () => resolve()
          script.onerror = (e) => {
            loaded = undefined
            reject(e)
          }
          script.src = url
          document.head.append(script)
        }),
    )
  await loaded
  return (
    window as unknown as { opensheetmusicdisplay: { OpenSheetMusicDisplay: typeof OpenSheetMusicDisplay } }
  ).opensheetmusicdisplay
}
export function Reader({
  item,
  children,
  autoPage,
}: {
  item: DocumentData
  children?: React.ReactNode
  autoPage?: number
}) {
  const [opened, setDoc] = useState<{ item: DocumentData; pdf: PDFDocumentProxy; source: string | symbol }>(),
    [page, setPage] = useState(item.page || 1),
    [scale, zoom] = useState(1),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(true),
    [url, setUrl] = useState('')
  const [sync, setSync] = useState(true)
  const active = opened?.item === item ? opened : undefined
  const pdf = active?.pdf
  useEffect(() => {
    if (autoPage && sync) setPage(autoPage)
  }, [autoPage, sync])
  const canvas = useRef<HTMLCanvasElement>(null),
    div = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null)
  const image = item.file && /\.(png|jpe?g|webp)$/i.test(item.file.name)
  const [layout, refreshLayout] = useState(0)
  useEffect(() => {
    const container = div.current,
      xml = item.xml
    if (!container || !xml) return
    const controller = new AbortController()
    const { signal } = controller
    setBusy(true)
    setError('')
    // Even a warm loader yields until the parent dialog has called showModal().
    void getXml()
      .then(({ OpenSheetMusicDisplay }) =>
        scores.render({
          xml,
          container,
          scale,
          signal,
          create: () => new OpenSheetMusicDisplay(container, { autoResize: false, backend: 'svg' }),
        }),
      )
      .then(() => {
        if (!signal.aborted) setBusy(false)
      })
      .catch((e) => {
        if (signal.aborted) return
        console.warn(e)
        setError('无法渲染原谱。请检查文件内容，或下载谱本后用阅读器打开。')
      })
    return () => {
      controller.abort()
      container.replaceChildren()
    }
  }, [item, scale, layout])
  useEffect(() => {
    // Observe the viewport's outer width. Inserting a tall score can change the
    // inner width via its scrollbar, which must not start another layout.
    const viewport = body.current
    if (!item.xml || !viewport || typeof ResizeObserver === 'undefined') return
    let timer = 0,
      width = 0
    const observer = new ResizeObserver(() => {
      const next = viewport.offsetWidth
      if (!next || next === width) return
      clearTimeout(timer)
      if (width) timer = window.setTimeout(() => refreshLayout((n) => n + 1), 150)
      width = next
    })
    observer.observe(viewport, { box: 'border-box' })
    return () => {
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [item])
  useEffect(() => {
    if (item.xml) return
    const source = item.file ? Symbol() : item.pdf!
    let cancelled = false,
      uri = '',
      destroy = () => {}
    ;(async () => {
      const data = item.file ? new Uint8Array(await item.file.arrayBuffer()) : await bytes(item.pdf!)
      if (cancelled) return
      uri = URL.createObjectURL(new Blob([data], { type: image ? item.file!.type : 'application/pdf' }))
      setUrl(uri)
      if (image) {
        setBusy(false)
        return
      }
      const module = await pdfLib()
      if (cancelled) return
      const task = module.getDocument({
        data,
        BinaryDataFactory,
        useWorkerFetch: false,
        enableXfa: false,
        useSystemFonts: true,
        isOffscreenCanvasSupported: false,
      })
      destroy = () => {
        void task.destroy()
      }
      const doc = await task.promise
      if (!cancelled) setDoc({ item, pdf: doc, source })
    })().catch((e) => {
      if (!cancelled) console.warn(e)
      if (!cancelled) setError('无法渲染原谱。请检查文件内容，或下载谱本后用阅读器打开。')
    })
    return () => {
      cancelled = true
      if (typeof source === 'symbol') pages.forget(source)
      if (uri) URL.revokeObjectURL(uri)
      destroy()
    }
  }, [item, image])
  useEffect(() => {
    const c = canvas.current,
      container = body.current
    if (!active || !c || !container) return
    const controller = new AbortController()
    const { signal } = controller
    setBusy(true)
    setError('')
    void pages
      .render({
        pdf: active.pdf,
        source: active.source,
        page,
        scale,
        canvas: c,
        signal,
        view: () => {
          const style = getComputedStyle(c)
          return {
            width: container.clientWidth,
            dpr: window.devicePixelRatio,
            theme: style.colorScheme + '/' + style.backgroundColor,
          }
        },
      })
      .then(() => {
        if (!signal.aborted) {
          setBusy(false)
          container.scrollTop = 0
        }
      })
      .catch(() => {
        if (!signal.aborted) setError('这页谱面无法显示')
      })
    return () => controller.abort()
  }, [active, page, scale])
  return (
    <div className="reader">
      <div className="readingControls">
        {pdf && (
          <>
            <button
              disabled={page <= 1}
              aria-label="上一页"
              onClick={() => {
                setSync(false)
                setPage(page - 1)
              }}
            >
              <ChevronLeft />
            </button>
            <span>
              {page} / {pdf.numPages}
            </span>
            <button
              aria-label="下一页"
              disabled={page >= pdf.numPages}
              onClick={() => {
                setSync(false)
                setPage(page + 1)
              }}
            >
              <ChevronRight />
            </button>
          </>
        )}
        {autoPage && (
          <button aria-pressed={sync} onClick={() => setSync(!sync)}>
            跟谱翻页
          </button>
        )}
        <button aria-label="缩小谱面" disabled={scale <= 0.75} onClick={() => zoom(scale - 0.25)}>
          <Minus />
        </button>
        <button onClick={() => zoom(1)}>{Math.round(scale * 100)}%</button>
        <button aria-label="放大谱面" disabled={scale >= 3} onClick={() => zoom(scale + 0.25)}>
          <Plus />
        </button>
        {item.pdf && url && (
          <a download={item.name + '.pdf'} href={url}>
            <Download />
            谱本
          </a>
        )}
      </div>
      {children}
      <div className="pages" ref={body}>
        {error ? <p role="alert">{error}</p> : busy && <p role="status">正在排版…</p>}
        {item.xml ? (
          <div ref={div} style={{ width: 100 * scale + '%', minWidth: '620px' }} />
        ) : image ? (
          <img
            src={url || undefined}
            alt="导入的图片谱"
            onError={() => setError('无法读取图片')}
            style={{ width: 100 * scale + '%' }}
          />
        ) : (
          <canvas ref={canvas} style={{ width: 100 * scale + '%' }} />
        )}
      </div>
    </div>
  )
}
