// node --import tsx tests/pdf-page-cache.mjs (after npm run build).
// Compare the real Reader raster path with an uncached revisit in the same PDF.js document.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PdfPageCache } from '../src/ui/pdfPages.ts'

const source = 'scores/1727.pdf'
const bytes = readFileSync('dist/' + source)
const canvas = () => createCanvas(1, 1)
const view = () => ({ width: 1222, dpr: 2, theme: 'light/white' })
const pixels = (c) => Buffer.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer)
// Force queued drawing work to finish before stopping each timer. Full-page
// RGBA checks run outside the timed sections.
const flush = (c) => c.getContext('2d').getImageData(0, 0, 1, 1)
const median = (samples) => samples.sort((a, b) => a - b)[samples.length >> 1]

// Pre-cache Reader code, including getPage and the original viewport calculation.
async function redraw(pdf, c) {
  const p = await pdf.getPage(1)
  const basic = p.getViewport({ scale: 1 })
  const factor = Math.min(2900 / basic.width, 3500 / basic.height, (1200 * 1.75) / basic.width)
  const viewport = p.getViewport({ scale: factor })
  c.width = viewport.width
  c.height = viewport.height
  await p.render({ canvas: c, viewport }).promise
}

const first = [],
  back = [],
  hit = []
for (let i = 0; i < 6; i++) {
  const task = getDocument({
    data: new Uint8Array(bytes),
    useWorkerFetch: false,
    enableXfa: false,
    useSystemFonts: true,
    isOffscreenCanvasSupported: false,
  })
  try {
    const doc = await task.promise
    const cache = new PdfPageCache(canvas)
    const screen = canvas()
    const signal = new AbortController().signal
    const reads = []
    const pdf = {
      fingerprints: doc.fingerprints,
      getPage(page) {
        reads.push(page)
        return doc.getPage(page)
      },
    }
    const show = (page) => cache.render({ pdf, source, page, scale: 1, canvas: screen, view, signal })
    const start = performance.now()
    await show(1)
    flush(screen)
    const fresh = performance.now() - start
    assert.deepEqual([screen.width, screen.height], [2100, 2969])
    const expected = pixels(screen)
    await show(2)
    assert.ok(!expected.equals(pixels(screen)), 'Page 2 must replace page 1')

    const afterTurn = performance.now()
    await show(1)
    flush(screen)
    const restored = performance.now() - afterTurn
    assert.deepEqual(reads, [1, 2], 'Hit must skip getPage and render')
    assert.deepEqual([screen.width, screen.height], [2100, 2969])
    assert.ok(expected.equals(pixels(screen)), 'Cached pixels differ from first render')

    // Run the old revisit last, allowing PDF.js to reuse its page and operator list.
    const beforeRedraw = performance.now()
    await redraw(doc, screen)
    flush(screen)
    const repeated = performance.now() - beforeRedraw
    assert.ok(expected.equals(pixels(screen)), 'Pixels differ from original path')
    cache.forget(source)
    if (i) {
      first.push(fresh)
      back.push(repeated)
      hit.push(restored)
    }
  } finally {
    await task.destroy()
  }
}
console.log('PDF 1727 / 1 → 2 → 1 / 2100 × 2969 / 1 warmup + 5 samples / median')
const cold = median(first),
  uncached = median(back),
  cached = median(hit)
console.log('First paint incl. snapshot', cold.toFixed(3), 'ms')
console.log('Uncached revisit', uncached.toFixed(3), 'ms')
console.log('Cached revisit', cached.toFixed(3), 'ms')
console.log(
  'First / hit',
  (cold / cached).toFixed(1) + '×',
  '· Revisit / hit',
  (uncached / cached).toFixed(1) + '×',
)
console.log('RGBA identical to first and uncached render, no getPage on hit')
