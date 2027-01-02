import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DOMParser } from '@xmldom/xmldom'
import { XmlScoreCache } from '../src/ui/xmlScores'

const svg = 'http://www.w3.org/2000/svg'
const xlink = 'http://www.w3.org/1999/xlink'
const score = '<score-partwise>A</score-partwise>'
const other = '<score-partwise>B</score-partwise>'

// A separate document per fixture. Supply only the browser APIs xmldom lacks.
function fixture() {
  const doc = new DOMParser().parseFromString('<html/>', 'text/html') as unknown as Document
  const cache = new XmlScoreCache()
  const stats = { created: 0, loaded: 0, rendered: 0, disposed: 0 }
  const view = { width: 1222, theme: 'light', padding: '0px', fontReady: true }
  const behavior = { load: async () => {}, failRender: false, empty: false, label: 'A < B & C', extra: 0 }
  Object.assign(doc, { fonts: { check: () => view.fontReady } })
  function host() {
    const container = doc.createElement('div')
    Object.defineProperty(container, 'offsetWidth', { get: () => view.width })
    container.replaceChildren = () => {
      while (container.firstChild) container.removeChild(container.firstChild)
    }
    return container
  }
  const target = host()
  const open = (xml = score, scale = 1, container = target, signal = new AbortController().signal) =>
    cache.render({
      xml,
      container,
      signal,
      scale,
      create: () => {
        stats.created++
        return {
          async load(input) {
            stats.loaded++
            assert.equal(input, xml)
            await behavior.load()
            return {}
          },
          render() {
            stats.rendered++
            if (behavior.empty) return
            for (let i = 0; i < 2; i++) {
              const page = container.appendChild(doc.createElement('div'))
              page.setAttribute('id', 'osmdCanvasPage' + (i + 1))
              const staff = page.appendChild(doc.createElementNS(svg, 'svg'))
              staff.setAttribute('viewBox', '0 0 ' + view.width + ' 100')
              const path = staff.appendChild(doc.createElementNS(svg, 'path'))
              path.setAttribute('d', 'M1 1 L2 2')
              path.setAttributeNS(xlink, 'xlink:href', '#note')
              const label = staff.appendChild(doc.createElementNS(svg, 'text'))
              label.textContent = behavior.label
              if (behavior.failRender) throw Error('incomplete')
              for (let n = 0; n < behavior.extra; n++) {
                const rect = staff.appendChild(doc.createElementNS(svg, 'rect'))
                rect.setAttribute('width', '1')
              }
            }
            const cursor = container.appendChild(doc.createElement('img'))
            cursor.setAttribute('style', 'display:none')
          },
          dispose() {
            stats.disposed++
          },
        }
      },
    })
  Object.defineProperty(doc, 'view', { value: view })
  return { stats, view, behavior, host, target, open }
}

test.before(() => {
  Reflect.set(globalThis, 'getComputedStyle', (container: HTMLElement) => {
    const view = Reflect.get(container.ownerDocument, 'view')
    return { colorScheme: view.theme, paddingLeft: view.padding }
  })
})
test.after(() => {
  Reflect.deleteProperty(globalThis, 'getComputedStyle')
})

test('MusicXML 回切和多次重开精确保留多页 SVG，定位、高亮及光标不互相影响', async () => {
  const { open, target, host, stats } = fixture()
  await open()
  const expected = target.toString()
  const original = target.getElementsByTagName('path')[0]
  original.setAttribute('fill', 'yellow')
  target.lastChild!.textContent = 'moved'
  const second = host()
  await open(other, 1, second)
  await open(score, 1, second)
  assert.equal(second.toString(), expected)
  const copy = second.getElementsByTagName('path')[0]
  assert.notEqual(copy, original)
  assert.equal(copy.namespaceURI, svg)
  assert.equal(copy.getAttributeNS(xlink, 'href'), '#note')
  copy.setAttribute('fill', 'red')
  second.removeChild(second.firstChild!)
  assert.equal(original.getAttribute('fill'), 'yellow')
  await open()
  assert.equal(target.toString(), expected)
  assert.equal(target.getElementsByTagName('svg').length, 2)
  assert.deepEqual(stats, { created: 2, loaded: 2, rendered: 2, disposed: 2 })
})

test('按谱面全文、实际内容宽度、缩放、主题和字体状态匹配，加载中变化按绘制时取值', async () => {
  const { open, view, stats, behavior } = fixture()
  behavior.load = async () => {
    view.width = 800
  }
  await open()
  behavior.load = async () => {}
  await open()
  assert.equal(stats.loaded, 1)
  view.width = 1222
  await open()
  view.padding = '8px'
  await open()
  await open(score, 1.25)
  view.theme = 'dark'
  await open(score, 1.25)
  view.fontReady = false
  await open(score, 1.25)
  await open(other, 1.25)
  await open(score, 1.25)
  assert.equal(stats.loaded, 7)
  view.width = 0
  await open()
  await open()
  assert.equal(stats.loaded, 9)
})

test('按最近使用顺序保留四份，命中刷新顺序，超长谱面不挤走已有项', async () => {
  const { open, stats, behavior } = fixture()
  for (const key of ['A', 'B', 'C', 'D', 'A', 'E', 'A']) await open(key)
  assert.equal(stats.rendered, 5)
  await open('B')
  assert.equal(stats.rendered, 6)
  behavior.label = 'x'.repeat(2 * 1024 * 1024)
  await open('oversize')
  await open('oversize')
  await open('D')
  assert.equal(stats.rendered, 8)
  await open('C')
  assert.equal(stats.rendered, 9)
  await open('A')
  assert.equal(stats.rendered, 9)
})

test('元素和属性共计超过六万时淘汰旧谱，单份超限只显示不保存', async () => {
  const { open, stats, behavior } = fixture()
  // Two pages, each extra rect accounts for one element and one attribute.
  behavior.extra = 8000
  for (const key of ['A', 'A', 'B', 'B', 'A']) await open(key)
  assert.equal(stats.rendered, 3)
  behavior.extra = 15000
  await open('C')
  await open('C')
  await open('A')
  assert.equal(stats.rendered, 5)
})

test('XML 键与 SVG 文本共用总预算，按最旧项释放', async () => {
  const { open, stats, behavior } = fixture()
  const large = 'x'.repeat(1024 * 1024)
  behavior.label = large
  await open(large)
  await open(large)
  await open(other)
  await open(other)
  await open(large)
  assert.equal(stats.rendered, 3)
})

test('恢复中断时清掉残页并正常排版，下一次可重新命中', async () => {
  const { open, target, stats } = fixture()
  await open()
  const doc = target.ownerDocument
  const create = doc.createElementNS.bind(doc)
  let pages = 0
  Reflect.set(doc, 'createElementNS', (ns: string | null, name: string) => {
    if (name === 'svg' && ++pages === 2) throw Error('restore interrupted')
    return create(ns, name)
  })
  await open()
  assert.equal(target.getElementsByTagName('svg').length, 2)
  await open()
  assert.equal(stats.rendered, 2)
})

test('已取消、迟到、加载失败、排版中断或空结果都不污染重试', async () => {
  const { open, stats, target, behavior } = fixture()
  const controller = new AbortController()
  let resume!: () => void
  behavior.load = () =>
    new Promise<void>((resolve) => {
      resume = resolve
    })
  const old = open(score, 1, target, controller.signal)
  controller.abort()
  behavior.load = async () => {}
  await open(other)
  const current = target.firstChild
  resume()
  await old
  await open(other, 1, target, controller.signal)
  assert.equal(target.firstChild, current)
  assert.equal(stats.rendered, 1)
  behavior.load = async () => {
    throw Error('load failed')
  }
  await assert.rejects(open(), /load failed/)
  behavior.load = async () => {}
  behavior.failRender = true
  await assert.rejects(open(), /incomplete/)
  behavior.failRender = false
  behavior.empty = true
  await open()
  behavior.empty = false
  await open()
  await open()
  assert.deepEqual(stats, { created: 6, loaded: 6, rendered: 4, disposed: 6 })
  assert.equal(target.getElementsByTagName('svg').length, 2)
})
