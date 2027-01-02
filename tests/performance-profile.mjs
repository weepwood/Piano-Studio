// node --import tsx tests/performance-profile.mjs (after npm run build).
// Standalone Node benchmark, not a timing assertion for CI. No server or audio device needed.
import { createRequire } from 'node:module'
import { DOMParser, Node, Element } from '@xmldom/xmldom'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { library, readEdition } from '../src/library/index.ts'
import { searchEditions, searchTerms } from '../src/library/search.ts'
import { Piano } from '../src/audio/piano.ts'
import { Transport } from '../src/audio/transport.ts'
import { midi } from '../src/music/midi.ts'
import { harmonySegments } from '../src/music/harmony.ts'
import { cascade } from '../src/ui/cascade.ts'
import { fitSong, keyboardLayout } from '../src/ui/keys.ts'
import { XmlScoreCache } from '../src/ui/xmlScores.ts'

const rows = []
const median = (samples) => samples.sort((a, b) => a - b)[samples.length >> 1]
const measure = (label, samples, unit) => rows.push([label, median(samples).toFixed(6), unit])
const asset = (path) => readFileSync('dist/' + path)
function resources(label, paths) {
  const size = paths.reduce((n, path) => n + statSync('dist/' + path).size, 0)
  rows.push([label, size, 'B / ' + paths.length + ' files'])
}

// Trace the real desktop preload graph with fresh preferences. Stub decoding only.
// Initial fetches are issued synchronously before preload's first await.
async function startup() {
  const html = asset('index.html').toString()
  const entry = ['index.html', ...Array.from(html.matchAll(/(?:src|href)="\.\/([^"]+)"/g), (m) => m[1])]
  const requests = []
  globalThis.window = {}
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.fetch = async (path) => {
    requests.push(path.slice(2))
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) }
  }
  globalThis.OfflineAudioContext = class {
    async decodeAudioData() {
      return { numberOfChannels: 1, length: 1, sampleRate: 44100, getChannelData: () => new Float32Array(1) }
    }
  }
  const piano = new Piano()
  const loading = piano.preload()
  const critical = requests.length
  await loading
  // Wait for the background piano warmup (including the spaced attack batches).
  for (let i = 0; i < 200 && (piano.warming || piano.pending.size); i++)
    await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(piano.warming, false)
  assert.equal(piano.pending.size, 0)
  const extra = requests.slice(critical)
  resources('Entry HTML + JS + CSS', entry)
  resources('Critical incl. initial samples', [...entry, ...requests.slice(0, critical)])
  resources('Initial samples', requests.slice(0, critical))
  resources(
    'Background keys',
    extra.filter((p) => p.startsWith('keys/')),
  )
  resources(
    'Background attacks',
    extra.filter((p) => p.startsWith('attacks/')),
  )
  resources('Startup incl. SW registration', [...entry, 'sw.js', ...requests])
}

function waterfall(song) {
  const noop = () => {}
  const gradient = () => ({ addColorStop: noop })
  const ctx = {
    getTransform: () => ({ a: 2, d: 2 }),
    createRadialGradient: gradient,
    createLinearGradient: gradient,
  }
  for (const key of 'clearRect fillRect drawImage setTransform beginPath roundRect fill stroke fillText moveTo arc lineTo'.split(
    ' ',
  ))
    ctx[key] = noop
  const { first, count } = fitSong(song, 25)
  const layout = keyboardLayout(first, count)
  const keys = { children: layout.map(() => ({ className: '' })) }
  const piano = { time: 0, manual: [], stopAuto: noop }
  const t = new Transport(piano, song)
  t.status = 'playing'
  const times = []
  const random = Math.random
  const previous = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  try {
    for (let pass = 0; pass < 13; pass++) {
      let seed = 1029
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
      const frame = cascade(ctx, layout, keys, t, 'polar', 1440, 460, false)
      let start
      for (let i = -60; i < 120; i++) {
        if (i === 0) start = performance.now()
        piano.time = 1 + i / 60
        frame(piano.time * 1000)
      }
      if (pass >= 2) times.push((performance.now() - start) / 120)
    }
  } finally {
    Math.random = random
    globalThis.document = previous
  }
  measure('Waterfall JS / 1727 / DPR2', times, 'ms/frame')
}

async function catalogue() {
  const pair = ['1727', '471'].map((id) => library.find((e) => e.id === id))
  const buffers = new Map(
    pair.map((e) => ['./scores/' + e.id + '.mid', new Uint8Array(asset('scores/' + e.id + '.mid'))]),
  )
  let reads = 0
  globalThis.fetch = async (path) => {
    reads++
    const data = buffers.get(path)
    return { ok: true, arrayBuffer: async () => data.buffer.slice(0) }
  }
  const e = pair[0],
    data = buffers.get('./scores/1727.mid')
  const options = { hands: e.hands.split('').map((h) => (h === 'l' ? 'left' : 'right')), pickup: e.pickup }
  const song = midi(data, e.title, options)
  song.id = e.id
  assert.equal(song.notes.length, e.count)
  const t = new Transport({ stopAuto() {} }, song)
  const search = [],
    parse = [],
    harmony = [],
    switchCosts = []
  for (let i = 0; i < 36; i++) {
    let start = performance.now()
    const hits = searchEditions(searchTerms('肖邦'))
    const elapsed = performance.now() - start
    assert.ok(hits.length)
    start = performance.now()
    const parsed = midi(data, e.title, options)
    const cost = performance.now() - start
    assert.equal(parsed.notes.length, e.count)
    start = performance.now()
    t.change(song)
    const switchCost = performance.now() - start
    if (i >= 5) {
      search.push(elapsed)
      parse.push(cost)
      switchCosts.push(switchCost)
    }
  }
  for (let i = 0; i < song.bars.length; i++) {
    const start = performance.now()
    const segments = harmonySegments(song, i)
    const elapsed = performance.now() - start
    assert.ok(segments.length)
    if (i >= 4) harmony.push(elapsed)
  }
  measure('Search 肖邦 / ' + library.length, search, 'ms/query')
  measure('MIDI parse / 1727', parse, 'ms/song')
  measure('Transport.change / 1727', switchCosts, 'ms/song')
  measure('Harmony / 1727 consecutive bars', harmony, 'ms/bar')
  waterfall(song)
  // Alternate two real editions. Exclude disk, network, audio and React from both runs.
  for (const activate of [false, true]) {
    const times = []
    const batch = 32
    for (let i = 0; i < 13; i++) {
      if (i === 2) reads = 0
      const start = performance.now()
      for (let j = 0; j < batch; j++) {
        const next = await readEdition(pair[j % 2])
        if (activate) t.change(next)
      }
      if (i >= 2) times.push((performance.now() - start) / batch)
    }
    measure(
      'Reopen 1727 ↔ 471' + (activate ? ' + Transport.change' : ''),
      times,
      'ms/song · ' + reads + '/' + times.length * batch + ' fetch',
    )
  }
}

async function pdf() {
  const bytes = asset('scores/1727.pdf')
  const open = [],
    paint = []
  for (let i = 0; i < 6; i++) {
    const data = new Uint8Array(bytes)
    const start = performance.now()
    const task = getDocument({
      data,
      useWorkerFetch: false,
      enableXfa: false,
      useSystemFonts: true,
      isOffscreenCanvasSupported: false,
    })
    try {
      const doc = await task.promise
      const page = await doc.getPage(1)
      const loaded = performance.now()
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({
        scale: Math.min(2900 / base.width, 3500 / base.height, (1200 * 1.75) / base.width),
      })
      const canvas = createCanvas(viewport.width, viewport.height)
      await page.render({ canvas, viewport }).promise
      const end = performance.now()
      if (i) {
        open.push(loaded - start)
        paint.push(end - loaded)
      }
    } finally {
      await task.destroy()
    }
  }
  measure('PDF.js / 1727 / open + page 1', open, 'ms')
  measure('PDF.js / 1727 / paint page 1', paint, 'ms')
}

// OSMD requires browser DOM APIs even for SVG output. Use xmldom and real
// canvas text metrics in this standalone process. No CSS layout or paint.
async function xmlScore() {
  const document = new DOMParser().parseFromString('<html><head/><body/></html>', 'text/html')
  document.body = document.getElementsByTagName('body')[0]
  document.head = document.getElementsByTagName('head')[0]
  const create = document.createElement.bind(document)
  document.createElement = (name) => (name === 'canvas' ? createCanvas(1200, 800) : create(name))
  Object.defineProperty(Element.prototype, 'style', {
    get() {
      return (this._style ??= {})
    },
  })
  Object.defineProperties(Element.prototype, {
    classList: {
      get() {
        return {
          add: (...names) =>
            this.setAttribute('class', [this.getAttribute('class'), ...names].join(' ').trim()),
          contains: (name) => (this.getAttribute('class') || '').split(' ').includes(name),
        }
      },
    },
    firstElementChild: {
      get() {
        return this.children[0] ?? null
      },
    },
    nextElementSibling: {
      get() {
        let e = this.nextSibling
        while (e && e.nodeType !== 1) e = e.nextSibling
        return e
      },
    },
    childElementCount: {
      get() {
        return this.children.length
      },
    },
  })
  const pen = createCanvas(1, 1).getContext('2d')
  Element.prototype.getBBox = function () {
    const size = parseFloat(this.getAttribute('font-size')) || 12
    pen.font = size + 'px sans-serif'
    const text = pen.measureText(this.textContent)
    return {
      x: 0,
      y: 0,
      width: text.width,
      height: text.actualBoundingBoxAscent + text.actualBoundingBoxDescent,
    }
  }
  Element.prototype.remove = function () {
    this.parentNode?.removeChild(this)
  }
  Element.prototype.replaceChildren = function () {
    while (this.firstChild) this.removeChild(this.firstChild)
  }
  document.querySelector = (selector) => document.getElementById(selector.slice(1))
  Object.assign(Element.prototype, {
    clientWidth: 1222,
    offsetWidth: 1222,
    getBoundingClientRect() {
      return { width: 1222, height: 800, x: 0, y: 0, left: 0, top: 0 }
    },
  })
  Object.assign(globalThis, { window: globalThis, document, DOMParser, Node, Element, HTMLElement: Element })
  globalThis.getComputedStyle = () => ({
    width: '1222px',
    paddingLeft: '0px',
    paddingRight: '0px',
    getPropertyValue: () => '0px',
  })

  const { OpenSheetMusicDisplay } = createRequire(import.meta.url)('opensheetmusicdisplay')
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">' +
    Array.from(
      { length: 32 },
      (_, i) =>
        '<measure number="' +
        (i + 1) +
        '">' +
        (i
          ? ''
          : '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>') +
        '<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>'.repeat(
          4,
        ) +
        '</measure>',
    ).join('') +
    '</part></score-partwise>'

  const load = [],
    render = [],
    uncached = [],
    first = [],
    hit = []
  const options = { autoResize: false, backend: 'svg' }
  const mount = () => document.body.appendChild(document.createElement('div'))
  // Keep the old load/render breakdown and separately time the complete old open.
  async function original(i) {
    const div = mount()
    const open = performance.now()
    const osmd = new OpenSheetMusicDisplay(div, options)
    const start = performance.now()
    await osmd.load(xml)
    const loaded = performance.now()
    osmd.render()
    const end = performance.now()
    if (i) {
      load.push(loaded - start)
      render.push(end - loaded)
      uncached.push(end - open)
    }
    assert.ok(div.getElementsByTagName('svg').length && div.getElementsByTagName('path').length)
    osmd.dispose()
    div.remove()
  }
  let pathCount
  async function cached(i) {
    const cache = new XmlScoreCache()
    let creates = 0
    async function open(container) {
      const request = {
        container,
        xml,
        scale: 1,
        signal: new AbortController().signal,
        create: () => {
          creates++
          return new OpenSheetMusicDisplay(container, options)
        },
      }
      const start = performance.now()
      await cache.render(request)
      return performance.now() - start
    }
    const div = mount()
    const cold = await open(div)
    const paths = div.getElementsByTagName('path')
    pathCount = paths.length
    assert.ok(div.getElementsByTagName('svg').length && paths.length)
    const expected = div.toString()
    paths[0].setAttribute('fill', 'orange')
    div.remove()
    const next = mount()
    const warm = await open(next)
    assert.equal(creates, 1, 'a hit must skip OSMD construction, load and render')
    assert.equal(next.toString(), expected, 'all pages, attributes, text and path geometry must match')
    assert.notEqual(next.getElementsByTagName('path')[0], paths[0])
    next.remove()
    if (i) {
      first.push(cold)
      hit.push(warm)
    }
  }
  for (let i = 0; i < 6; i++) {
    if (i % 2) await original(i)
    await cached(i)
    if (!(i % 2)) await original(i)
  }
  measure('OSMD / 32 bars / load', load, 'ms')
  measure('OSMD / 32 bars / SVG', render, 'ms')
  measure('OSMD / original open', uncached, 'ms')
  measure('OSMD / first + save', first, 'ms')
  measure('OSMD / reopen', hit, 'ms · ' + pathCount + ' paths · 0/' + hit.length + ' OSMD creations')
  rows.push(['OSMD / first vs hit', (median(first) / median(hit)).toFixed(2), 'x'])
  rows.push(['OSMD / original vs hit', (median(uncached) / median(hit)).toFixed(2), 'x'])
}

await startup()
await catalogue()
delete globalThis.window
await pdf()
await xmlScore()
console.log('Operation | Median or size | Unit')
for (const row of rows) console.log(row.join(' | '))
