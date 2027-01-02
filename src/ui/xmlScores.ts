import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'

// Count attributes as nodes too. The text budget includes the exact MusicXML
// key, SVG paths, names, namespaces and text, in UTF-16 code units.
const maxScores = 4
const maxNodes = 60_000
const maxChars = 4 * 1024 * 1024

type Markup =
  | string
  | {
      ns: string | null
      name: string
      attributes: [string | null, string, string][]
      children: Markup[]
    }
type Snapshot = { xml: string; key: string; pages: Markup[]; nodes: number; chars: number }
type Request = {
  xml: string
  container: HTMLElement
  scale: number
  signal: AbortSignal
  create: () => Pick<OpenSheetMusicDisplay, 'load' | 'render' | 'dispose'>
}

function layoutKey(container: HTMLElement, scale: number) {
  const style = getComputedStyle(container)
  // Match OSMD's content width. The Reader applies zoom via the host's CSS width.
  const px = (s: string) => parseFloat(s) || 0
  const width =
    container.offsetWidth -
    px(style.paddingLeft) -
    px(style.paddingRight) -
    px(style.borderLeftWidth) -
    px(style.borderRightWidth)
  if (width <= 0) return
  return JSON.stringify([
    width,
    scale,
    style.colorScheme,
    style.color,
    style.backgroundColor,
    style.fontFamily,
    style.fontSize,
    style.fontWeight,
    style.fontStyle,
    container.ownerDocument.fonts?.check('16px Bravura'),
  ])
}

// Only keep inert markup, never the live DOM, OSMD instance, handlers or cursor.
// Materialize with DOM APIs so no local file content is parsed as HTML.
function snapshot(container: HTMLElement, xml: string, key: string): Snapshot | undefined {
  let nodes = 0,
    chars = xml.length + key.length
  let hasSvg = false
  if (chars > maxChars) return
  function count(length: number) {
    chars += length
    if (++nodes > maxNodes || chars > maxChars) throw RangeError('Score exceeds cache budget')
  }
  function children(parent: Node) {
    const result: Markup[] = []
    for (let n = parent.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) {
        const text = n.nodeValue ?? ''
        count(text.length)
        result.push(text)
        continue
      }
      if (n.nodeType !== 1) throw Error('Unsupported score node')
      const e = n as Element
      const ns = e.namespaceURI,
        name = e.prefix ? e.tagName : e.localName
      if (name === 'svg') hasSvg = true
      count((ns?.length ?? 0) + name.length)
      const attributes: [string | null, string, string][] = []
      for (const a of e.attributes) {
        count((a.namespaceURI?.length ?? 0) + a.name.length + a.value.length)
        attributes.push([a.namespaceURI, a.name, a.value])
      }
      result.push({ ns, name, attributes, children: children(e) })
    }
    return result
  }
  const pages = children(container)
  if (hasSvg) return { xml, key, pages, nodes, chars }
}

function restore(parent: Element, children: Markup[]) {
  const doc = parent.ownerDocument
  for (const child of children) {
    if (typeof child === 'string') {
      parent.appendChild(doc.createTextNode(child))
      continue
    }
    const element = doc.createElementNS(child.ns, child.name)
    for (const [ns, name, value] of child.attributes) {
      if (ns) element.setAttributeNS(ns, name, value)
      else element.setAttribute(name, value)
    }
    restore(element, child.children)
    parent.appendChild(element)
  }
}

export class XmlScoreCache {
  private readonly entries: Snapshot[] = [] // Oldest first, shared across Reader mounts.

  private save(entry: Snapshot) {
    const list = this.entries
    const previous = list.findIndex((e) => e.key === entry.key && e.xml === entry.xml)
    if (previous >= 0) list.splice(previous, 1)
    list.push(entry)
    while (
      list.length > maxScores ||
      list.reduce((sum, e) => sum + e.nodes, 0) > maxNodes ||
      list.reduce((sum, e) => sum + e.chars, 0) > maxChars
    )
      list.shift()
  }

  async render({ xml, container, scale, signal, create }: Request) {
    if (signal.aborted) return
    container.replaceChildren()
    const key = layoutKey(container, scale)
    const index = this.entries.findIndex((e) => e.key === key && e.xml === xml)
    if (index >= 0) {
      const [entry] = this.entries.splice(index, 1)
      try {
        restore(container, entry.pages)
        this.entries.push(entry)
        return
      } catch {
        // Discard an unusable snapshot and fall back to a fresh render.
        container.replaceChildren()
      }
    }

    const osmd = create()
    try {
      await osmd.load(xml)
      if (signal.aborted) return
      const current = layoutKey(container, scale)
      osmd.render()
      if (!current || signal.aborted) return
      try {
        const entry = snapshot(container, xml, current)
        if (entry) this.save(entry)
      } catch {
        // Oversize or unsupported pages remain visible without being retained.
      }
    } finally {
      // dispose releases OSMD listeners and its warm keeper, leaving the SVG visible.
      osmd.dispose()
    }
  }
}
