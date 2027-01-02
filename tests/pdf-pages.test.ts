import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PDFPageProxy } from 'pdfjs-dist'
import { PdfPageCache } from '../src/ui/pdfPages'

type Request = Parameters<PdfPageCache['render']>[0]
type Canvas = HTMLCanvasElement & { ink: string; lost: boolean }

function surface() {
  const canvas = {
    width: 300,
    height: 150,
    ink: '',
    lost: false,
    getContext: () => ({
      isContextLost: () => canvas.lost,
      drawImage(from: Canvas, x: number, y: number) {
        assert.deepEqual([canvas.width, canvas.height, x, y], [from.width, from.height, 0, 0])
        canvas.ink = from.ink
      },
    }),
  } as unknown as Canvas
  return canvas
}

function fixture() {
  const screen = surface(),
    snapshots: Canvas[] = []
  const reads: number[] = [],
    draws: number[] = [],
    cancelled: number[] = []
  const view = { width: 622, dpr: 2, theme: 'light/white' }
  const behavior = { finish: () => Promise.resolve(), allocationFailure: false }
  const cache = new PdfPageCache(() => {
    if (behavior.allocationFailure) throw Error('no canvas')
    const snapshot = surface()
    snapshots.push(snapshot)
    return snapshot
  })
  const pdf = {
    fingerprints: ['score', null],
    async getPage(page: number) {
      reads.push(page)
      if (page < 1) throw Error('invalid page')
      return {
        getViewport: ({ scale }: { scale: number }) => ({ width: 2900 * scale, height: 3500 * scale }),
        render({ canvas }: { canvas: Canvas }) {
          draws.push(page)
          canvas.ink = page + '/' + draws.length
          return { promise: behavior.finish(), cancel: () => cancelled.push(page) }
        },
      } as unknown as PDFPageProxy
    },
  }
  function show(page: number, options: Partial<Request> = {}) {
    return cache.render({
      source: 'scores/a.pdf',
      pdf,
      page,
      scale: 1,
      canvas: screen,
      signal: new AbortController().signal,
      view: () => view,
      ...options,
    })
  }
  return { cache, show, screen, view, pdf, reads, draws, snapshots, cancelled, behavior }
}

test('PDF 回翻与切曲重开跳过取页与重绘，区分版本、本地文件和显示参数', async () => {
  const { show, screen, pdf, reads, draws, view, cache } = fixture()
  await show(1)
  const first = screen.ink
  await show(2)
  await show(1, { source: 'scores/b.pdf' })
  assert.notEqual(screen.ink, first)
  const reopened = surface()
  await show(1, { pdf: { ...pdf }, canvas: reopened })
  assert.equal(reopened.ink, first)
  assert.equal(reopened.width, 1050)
  assert.deepEqual(reads, [1, 2, 1])
  assert.deepEqual(draws, reads)
  await show(1, { pdf: { ...pdf, fingerprints: ['score', 'revision'] } })
  await show(1, { scale: 1.5 })
  assert.equal(screen.width, 1575)
  view.width++
  await show(1)
  view.dpr = 1
  await show(1)
  view.theme = 'dark/black'
  await show(1)
  await show(1)
  assert.equal(reads.length, 8)
  const source = Symbol('same.pdf')
  await show(1, { source })
  await show(1, { source: Symbol('same.pdf') })
  await show(1, { source })
  cache.forget(source)
  await show(1, { source })
  assert.equal(reads.length, 11)
})

test('PDF 按最近使用顺序淘汰第 5 张小页，释放画布，像素预算优先于页数', async () => {
  const { show, reads, view, snapshots } = fixture()
  for (const page of [1, 2, 3, 4, 1, 5, 1]) await show(page)
  assert.deepEqual(reads, [1, 2, 3, 4, 5])
  assert.equal(snapshots[1].width, 0)
  assert.equal(snapshots[1].height, 0)
  await show(2)
  assert.equal(reads.length, 6)

  view.width = 2200
  const memory = () => snapshots.reduce((n, c) => n + 4 * c.width * c.height, 0)
  for (const page of [7, 8, 7, 9, 7]) {
    await show(page)
    assert.ok(memory() <= 80 * 1024 * 1024)
  }
  assert.equal(memory(), 2 * 2900 * 3500 * 4)
  assert.deepEqual(reads.slice(6), [7, 8, 9])
  await show(8)
  assert.deepEqual(reads.slice(6), [7, 8, 9, 8])
})

test('PDF 取页中断、绘制中断、旧任务晚完成和失败重试都不会留下错误快照', async () => {
  const { show, draws, cancelled, behavior, snapshots, screen } = fixture()
  const before = new AbortController()
  const fetching = show(1, { signal: before.signal })
  before.abort()
  await fetching
  assert.deepEqual(draws, [])
  await assert.rejects(show(0), /invalid page/)
  behavior.finish = () => Promise.reject(Error('render failed'))
  await assert.rejects(show(1), /render failed/)
  assert.equal(snapshots.length, 0)

  let resolve!: () => void
  behavior.finish = () =>
    new Promise<void>((done) => {
      resolve = done
    })
  const during = new AbortController()
  const pending = show(1, { signal: during.signal })
  await Promise.resolve()
  during.abort()
  assert.deepEqual(cancelled, [1])
  behavior.finish = () => Promise.resolve()
  await show(1)
  const expected = screen.ink
  await show(2)
  resolve()
  await pending
  await show(1)
  assert.equal(screen.ink, expected)
  assert.deepEqual(draws, [1, 1, 1, 2])
  assert.equal(snapshots.length, 2)
})

test('PDF 无法分配离屏画布时仍显示原页，丢失的快照退回 PDF.js 重新绘制', async () => {
  const { show, behavior, screen, snapshots, draws } = fixture()
  behavior.allocationFailure = true
  await show(1)
  assert.equal(screen.ink, '1/1')
  behavior.allocationFailure = false
  await show(1)
  snapshots[0].lost = true
  await show(1)
  await show(1)
  assert.equal(snapshots[0].width, 0)
  assert.equal(screen.ink, '1/3')
  assert.deepEqual(draws, [1, 1, 1])
})
