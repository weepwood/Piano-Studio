import { useEffect, useState, useRef } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, Download } from 'lucide-react'
import { bytes, jsFile, portable } from '../assets'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
export type DocumentData = { name: string; file?: File; pdf?: string; xml?: string; page?: number }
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
  const [pdf, setDoc] = useState<PDFDocumentProxy>(),
    [page, setPage] = useState(item.page || 1),
    [scale, zoom] = useState(1),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(true),
    [url, setUrl] = useState('')
  const [sync, setSync] = useState(true)
  useEffect(() => {
    if (autoPage && sync) setPage(autoPage)
  }, [autoPage, sync])
  const canvas = useRef<HTMLCanvasElement>(null),
    div = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null)
  const image = item.file && /\.(png|jpe?g|webp)$/i.test(item.file.name)
  useEffect(() => {
    let cancelled = false,
      uri = '',
      destroy = () => {}
    ;(async () => {
      if (item.xml) {
        const { OpenSheetMusicDisplay } = await getXml()
        if (!div.current || cancelled) return
        const osmd = new OpenSheetMusicDisplay(div.current, { autoResize: false, backend: 'svg' })
        await osmd.load(item.xml)
        if (cancelled) return
        osmd.render()
        setBusy(false)
        return
      }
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
      if (!cancelled) setDoc(doc)
    })().catch((e) => {
      if (!cancelled) console.warn(e)
      if (!cancelled) setError('无法渲染原谱。请检查文件内容，或下载谱本后用阅读器打开。')
    })
    return () => {
      cancelled = true
      if (uri) URL.revokeObjectURL(uri)
      destroy()
    }
  }, [item, image])
  useEffect(() => {
    if (!pdf) return
    let cancelled = false,
      stop = () => {}
    setBusy(true)
    setError('')
    void pdf
      .getPage(page)
      .then(async (p) => {
        if (cancelled || !canvas.current || !body.current) return
        const c = canvas.current,
          basic = p.getViewport({ scale: 1 })
        const factor = Math.min(
          2900 / basic.width,
          3500 / basic.height,
          (Math.max(600, body.current.clientWidth - 22) * scale * 1.75) / basic.width,
        )
        const viewport = p.getViewport({ scale: factor })
        c.width = viewport.width
        c.height = viewport.height
        const task = p.render({ canvas: c, viewport })
        stop = () => task.cancel()
        await task.promise
        if (!cancelled) {
          setBusy(false)
          body.current.scrollTop = 0
        }
      })
      .catch(() => {
        if (!cancelled) setError('这页谱面无法显示')
      })
    return () => {
      cancelled = true
      stop()
    }
  }, [pdf, page, scale])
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
