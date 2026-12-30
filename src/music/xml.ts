import { DOMParser, type Element } from '@xmldom/xmldom'
import { Inflate } from 'fflate'
import { assemble, clamp, type RawBar, type RawNote, type Tempo, type Track, type Hand } from './model'

const max = 25 * 1024 ** 2
const kids = (e: Element, name?: string) =>
  Array.from(e.childNodes).filter(
    (n) => n.nodeType === 1 && (!name || (n as Element).localName === name),
  ) as Element[]
const child = (e: Element, name: string) => kids(e, name)[0] as Element | undefined
const str = (e: Element, name: string) => child(e, name)?.textContent?.trim() ?? ''
const desc = (e: Element, name: string) => Array.from(e.getElementsByTagName(name))
function clean(s: string) {
  if (
    s.length > max ||
    /<!ENTITY|<!DOCTYPE[^>]*\[|<(?:image|link|script|iframe|object|foreignObject)\b|\b(?:href|src|onload|onerror)\s*=/i.test(
      s,
    )
  )
    throw Error('谱面含外部资源、实体或未经支持的标记')
  return s
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/^\uFEFF/, '')
    .trim()
}
function parse(s: string) {
  try {
    const root = new DOMParser({
      onError(level) {
        if (level !== 'warning') throw Error()
      },
    }).parseFromString(s, 'application/xml').documentElement
    if (!root) throw Error()
    return root
  } catch {
    throw Error('无法读取 XML，请检查标签和编码')
  }
}
// Use central-directory sizes as a first check and bound actual inflated data independently.
export function openMxl(input: Uint8Array) {
  if (input.length > 5 * 1024 ** 2) throw Error('MXL 压缩文件上限为 5 MB')
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength),
    u16 = (i: number) => view.getUint16(i, true),
    u32 = (i: number) => view.getUint32(i, true)
  let end = input.length - 22
  while (end >= 0 && end > input.length - 65600 && u32(end) !== 0x06054b50) end--
  if (end < 0 || u32(end) !== 0x06054b50 || u16(end + 10) > 128)
    throw Error('MXL 目录无效或条目超过 128 项')
  const map = new Map<string, { start: number; size: number; method: number; bytes: number }>()
  const decode = new TextDecoder('utf-8', { fatal: true })
  let p = u32(end + 16),
    total = 0
  for (let i = 0; i < u16(end + 10); i++) {
    if (u32(p) !== 0x02014b50 || u16(p + 8) & 1) throw Error('不支持加密或残缺的 MXL')
    const len = u16(p + 28),
      name = decode.decode(input.subarray(p + 46, p + 46 + len)),
      off = u32(p + 42),
      size = u32(p + 20),
      bytes = u32(p + 24),
      method = u16(p + 10)
    if (
      !name ||
      name.startsWith('/') ||
      name.includes('\\') ||
      name.split('/').includes('..') ||
      name.includes(':') ||
      map.has(name) ||
      u32(off) !== 0x04034b50
    )
      throw Error('MXL 包含无效路径或重复条目')
    total += bytes
    const start = off + 30 + u16(off + 26) + u16(off + 28)
    if (total > max || start + size > end) throw Error('MXL 超出解压限制或数据残缺')
    map.set(name, { start, size, method, bytes })
    p += 46 + len + u16(p + 30) + u16(p + 32)
  }
  let used = 0
  function read(name: string) {
    const info = map.get(name)
    if (!info) throw Error('MXL 缺少容器清单或主谱')
    const { start, size, method, bytes } = info
    used += bytes
    if (used > max) throw Error('解压后的谱面超过 25 MB')
    if (method === 0 && size === bytes) return clean(decode.decode(input.subarray(start, start + size)))
    if (method !== 8) throw Error('不支持这种压缩格式')
    const result = new Uint8Array(bytes)
    let j = 0
    const stream = new Inflate((chunk) => {
      if (j + chunk.length > bytes) throw Error('实际解压大小异常')
      result.set(chunk, j)
      j += chunk.length
    })
    for (let i = 0; i < size; i += 2048)
      stream.push(input.subarray(start + i, start + Math.min(size, i + 2048)), i + 2048 >= size)
    if (j !== bytes) throw Error('MXL 文件截断')
    return clean(decode.decode(result))
  }
  const root = desc(parse(read('META-INF/container.xml')), 'rootfile')[0]?.getAttribute('full-path')
  if (!root) throw Error('未指定 MusicXML 主谱')
  return read(root)
}
type Item = RawNote & { key: string; stop: boolean; tie: boolean }
type Measure = {
  fifths: number
  notes: Item[]
  tempos: Tempo[]
  pedals: { beat: number; down: boolean }[]
  duration: number
  top: number
  bottom: number
  begin: boolean
  repeat: number
  ending?: number[]
  endingClose: boolean
}
const dynamics: Record<string, number> = {
  ppp: 25,
  pp: 37,
  p: 48,
  mp: 59,
  mf: 78,
  f: 90,
  ff: 105,
  fff: 120,
}
export function musicXml(raw: string, filename: string): ReturnType<typeof assemble> {
  const xml = clean(raw),
    root = parse(xml)
  if (root.localName !== 'score-partwise') throw Error('需要 score-partwise 格式的 MusicXML')
  const parts = kids(root, 'part')
  if (!parts.length || parts.length > 12) throw Error('乐谱需要 1 至 12 个声部组')
  const title = desc(root, 'work-title')[0]?.textContent?.trim() || str(root, 'movement-title') || filename
  const composer =
    desc(root, 'creator')
      .find((e) => e.getAttribute('type') === 'composer')
      ?.textContent?.trim() || '本地 MusicXML'
  const measures: Measure[] = [],
    tracks: Track[] = [],
    trackMap = new Map<string, number>(),
    warnings: string[] = []
  let readOnly = false,
    skipped = 0,
    grace = 0,
    number = 0
  if (
    desc(root, 'sound').some((e) =>
      ['dacapo', 'dalsegno', 'tocoda', 'fine'].some((k) => e.hasAttribute(k)),
    ) ||
    desc(root, 'transpose').length ||
    desc(root, 'measure-repeat').length
  ) {
    readOnly = true
    warnings.push('含移调、整小节重复或复杂跳转，仅提供原谱阅读')
  }
  for (const [pi, part] of parts.entries()) {
    let divisions = 1,
      fifths = 0,
      top = 4,
      bottom = 4,
      v = 75,
      ending: number[] | undefined
    const staves =
      desc(part, 'staves').some((x) => x.textContent === '2') ||
      desc(part, 'staff').some((x) => x.textContent === '2')
    const partName = desc(root, 'score-part').find((e) => e.getAttribute('id') === part.getAttribute('id'))
    const name = (partName && str(partName, 'part-name')) || '声部 ' + (pi + 1)
    for (const [index, measure] of kids(part, 'measure').entries()) {
      if (index >= 2500) throw Error('MusicXML 过长')
      const m = (measures[index] ??= {
        fifths,
        notes: [],
        tempos: [],
        pedals: [],
        duration: 0,
        top,
        bottom,
        begin: false,
        repeat: 0,
        ending,
        endingClose: false,
      })
      let pos = 0,
        prev = 0,
        longest = 0
      for (const e of kids(measure)) {
        switch (e.localName) {
          case 'attributes': {
            const key = child(e, 'key')
            if (key && str(key, 'fifths')) {
              const signed = Number(str(key, 'fifths'))
              if (Number.isInteger(signed) && Math.abs(signed) <= 7) fifths = signed
              if (!pi) m.fifths = fifths
            }
            const time = child(e, 'time')
            if (time) {
              top = str(time, 'beats')
                .split('+')
                .reduce((s, x) => s + Number(x), 0)
              bottom = +str(time, 'beat-type')
              if (!(
                Number.isInteger(top) &&
                Number.isInteger(bottom) &&
                top > 0 &&
                top <= 128 &&
                bottom > 0 &&
                bottom <= 128
              ))
                throw Error('未识别拍号')
            }
            if (str(e, 'divisions')) divisions = +str(e, 'divisions')
            if (!(divisions > 0 && divisions <= 1e8)) throw Error('无效的谱面时值单位')
            if (!pi) {
              m.top = top
              m.bottom = bottom
            }
            break
          }
          case 'barline': {
            if (pi) break
            const r = child(e, 'repeat'),
              a = child(e, 'ending')
            if (r?.getAttribute('direction') === 'forward') m.begin = true
            if (r?.getAttribute('direction') === 'backward') m.repeat = +(r.getAttribute('times') || 2)
            if (a?.getAttribute('type') === 'start') {
              ending = (a.getAttribute('number') || '1').split(/[, ]+/).map(Number)
              m.ending = ending
            } else if (a) {
              ending = undefined
              m.endingClose = true
            }
            break
          }
          case 'sound':
          case 'direction': {
            const sound = e.localName === 'sound' ? e : child(e, 'sound'),
              met = desc(e, 'metronome')[0]
            const unit = met
              ? (({ whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 } as Record<string, number>)[
                  str(met, 'beat-unit')
                ] ?? 1)
              : 1
            const bpm =
              Number(sound?.getAttribute('tempo')) ||
              (met ? Number(str(met, 'per-minute')) * unit * (child(met, 'beat-unit-dot') ? 1.5 : 1) : 0)
            const beat = Math.max(0, pos + (+str(e, 'offset') || 0) / divisions)
            if (bpm) m.tempos.push({ beat, bpm })
            const dyn = desc(e, 'dynamics')[0]
            if (dyn) v = dynamics[kids(dyn)[0]?.localName ?? ''] ?? v
            if (sound?.hasAttribute('dynamics'))
              v = clamp(Math.round(Number(sound.getAttribute('dynamics')) * 0.9) || v, 1, 127)
            const pedal = desc(e, 'pedal')[0]?.getAttribute('type') || sound?.getAttribute('damper-pedal')
            if (pedal) {
              if (pedal === 'change') m.pedals.push({ beat, down: false })
              m.pedals.push({ beat, down: !['stop', 'no', '0'].includes(pedal) })
            }
            break
          }
          case 'backup':
          case 'forward':
            pos = Math.max(0, pos + ((e.localName === 'backup' ? -1 : 1) * +str(e, 'duration')) / divisions)
            longest = Math.max(longest, pos)
            break
          case 'note': {
            if (++number > 50000) throw Error('MusicXML 音符数量超限')
            if (child(e, 'grace')) {
              grace++
              break
            }
            const len = +str(e, 'duration') / divisions,
              at = child(e, 'chord') ? prev : pos
            if (!(len > 0)) throw Error('乐谱中有无效时值')
            if (!child(e, 'chord')) {
              prev = pos
              pos += len
            }
            longest = Math.max(longest, at + len)
            const pit = child(e, 'pitch')
            if (!pit || child(e, 'cue')) break
            const step = str(pit, 'step'),
              oct = +str(pit, 'octave'),
              alt = +str(pit, 'alter') || 0
            const pitch = 12 * (oct + 1) + [0, 2, 4, 5, 7, 9, 11]['CDEFGAB'.indexOf(step)] + alt
            if (
              !/^[A-G]$/.test(step) ||
              !Number.isInteger(oct) ||
              oct < 0 ||
              oct > 8 ||
              Math.abs(alt) > 2 ||
              !Number.isInteger(pitch) ||
              pitch < 21 ||
              pitch > 108
            ) {
              skipped++
              break
            }
            const staff = str(e, 'staff') || '1',
              k = pi + '/' + staff
            const hand: Hand | undefined = staves ? (staff === '1' ? 'right' : 'left') : undefined
            if (!trackMap.has(k)) {
              trackMap.set(k, tracks.length)
              tracks.push({
                name: name + (hand ? (hand === 'right' ? ' · 上谱表' : ' · 下谱表') : ''),
                hand,
              })
            }
            const key = pi + '-' + (str(e, 'voice') || staff) + '-' + pitch
            const ties = [...kids(e, 'tie'), ...desc(e, 'tied')].map((t) => t.getAttribute('type'))
            const duration = desc(e, 'staccato').length ? len * 0.5 : len
            m.notes.push({
              beat: at,
              up: at + duration,
              velocity: v,
              track: trackMap.get(k)!,
              pitch,
              key,
              stop: ties.includes('stop'),
              tie: ties.includes('start'),
              spelling: step + oct,
            })
            break
          }
        }
      }
      m.duration = Math.max(m.duration, longest || (top * 4) / bottom)
    }
  }
  if (grace) warnings.push('演奏略过 ' + grace + ' 个装饰小音符，原谱保留')
  if (skipped) warnings.push('已略过 ' + skipped + ' 个微分音或音域外音符')
  const seq: number[] = []
  let start = 0,
    pass = 1
  for (let i = 0, steps = 0; i < measures.length;) {
    if (++steps > 5000) throw Error('乐谱反复次数过多')
    const m = measures[i]
    if (m.begin && pass === 1) start = i
    if (!m.ending || m.ending.includes(pass)) seq.push(i)
    if (m.repeat && pass < m.repeat) {
      pass++
      i = start
      continue
    }
    if (m.repeat || m.endingClose) {
      if (!measures[i + 1]?.ending) {
        pass = 1
        start = i + 1
      }
    }
    i++
  }
  const bars: RawBar[] = [],
    tempo: Tempo[] = [],
    notes: RawNote[] = [],
    visits = new Map<number, number>(),
    held = new Map<string, RawNote>(),
    pedals: { beat: number; down: boolean }[] = []
  let beat = 0
  for (const i of seq) {
    const m = measures[i],
      visit = (visits.get(i) || 0) + 1
    visits.set(i, visit)
    bars.push({
      fifths: m.fifths,
      beat,
      beats: m.duration,
      index: i,
      pass: visit,
      top: m.top,
      bottom: m.bottom,
    })
    for (const p of m.tempos) tempo.push({ ...p, beat: p.beat + beat })
    for (const p of m.pedals) pedals.push({ ...p, beat: p.beat + beat })
    for (const n of m.notes) {
      const previous = n.stop ? held.get(n.key) : undefined
      const item = previous ?? { ...n, beat: n.beat + beat, up: n.up + beat }
      if (previous) previous.up = n.up + beat
      else notes.push(item)
      if (n.tie) held.set(n.key, item)
      else held.delete(n.key)
      if (notes.length > 50000) throw Error('反复展开后音符过多')
    }
    beat += m.duration
  }
  let down = false,
    from = 0
  const spans: { from: number; to: number }[] = []
  for (const p of pedals.sort((a, b) => a.beat - b.beat).concat({ beat, down: false })) {
    if (down && !p.down) spans.push({ from, to: p.beat })
    if (!down && p.down) from = p.beat
    down = p.down
  }
  let j = 0
  for (const n of [...notes].sort((a, b) => a.up - b.up)) {
    while (spans[j]?.to <= n.up) j++
    if (spans[j]?.from <= n.up) n.release = spans[j].to
  }
  return { ...assemble(title, composer, notes, bars, tempo, tracks, warnings), xml, readOnly }
}
