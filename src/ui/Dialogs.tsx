import { Choice, namedOptions } from './Choice'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Play, ArrowUpRight, Check, Heart, Music2, Search, Trash2, X } from 'lucide-react'
import { library, type Edition } from '../library'
import wish from '../library/wishlist.json'
import type { LocalEntry } from '../library/local'
import { catalogue } from '../library/catalogues'
import { matchesRow, prepareSearchIndex, searchEditions, searchLocal, searchTerms } from '../library/search'
import {
  beethoven,
  animeFor,
  popular,
  originalTune,
  originalsByAlbum,
  newTune,
  chineseTune,
  soundtrack,
} from '../library/series'
import external from '../library/external.json'
import { barAt, fmt, type Song } from '../music/model'
import { portable, bytes } from '../assets'
import type { Transport } from '../audio/transport'
import { colors, type Color } from '../audio/acoustics'
import type { Quality } from '../audio/piano'
export function Modal({
  title,
  close,
  wide = false,
  children,
}: {
  title: string
  close: () => void
  wide?: boolean
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wideModal' : ''}
      ref={ref}
      aria-labelledby="dialogtitle"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <header className="dialogTitle">
        <h2 id="dialogtitle">{title}</h2>
        <button aria-label="关闭" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export const levels = ['全部难度', '入门', '进阶', '挑战']
type LibraryProps = {
  current: Song
  fav: string[]
  favorite: (id: string) => void
  choose: (e: Edition, hits: Edition[], play?: boolean) => void
  files: LocalEntry[]
  pick: (s: LocalEntry, direct?: boolean) => void
  remove: (s: LocalEntry) => void
  upload: () => void
  linkScore: (title: string) => void
  localTab: boolean
  storage: 'loading' | 'ok' | 'failed'
  onExport: (e?: LocalEntry) => Promise<void>
}
const featured = new Set(
  'b14-2 b14-3 b21-1 b23-1 b23-2 b17-3 k331-1 613 422 794 246 757 804 846 931 moon turkish 1693 926 75 504 1778 468 295 263 23 1777 1193 1741 937 610 203 1510 743 354 1023 1888 1379 1590 471 1687 1959 1647 1994 38 39 2035 1679 1171 898 2080'.split(
    ' ',
  ),
)
const collections: [string, (e: Edition) => boolean][] = [
  ['全部曲目', () => true],
  ['经典名曲', (e) => featured.has(e.id)],
  ['贝多芬奏鸣曲', (e) => beethoven.some((g) => g.includes(e))],
  ['上期 ' + library.filter(newTune).length, newTune],
  ['华语传唱', chineseTune],
  ['流行旋律', popular],
  ['动漫关联', (e) => !!animeFor(e)],
  ['网络配乐', soundtrack],
  ['原创 ' + library.filter(originalTune).length, originalTune],
  ['晴雨之间 ' + originalsByAlbum[0].length, (e) => originalsByAlbum[0].includes(e)],
  ['入门短曲', (e) => e.level === 1 && e.duration <= 180],
  ['奏鸣曲', (e) => e.title.includes('奏鸣曲') || e.id === 'turkish'],
  ['练习曲', (e) => /练习曲|练习|Op[.]? (100|599)/.test(e.title + ' ' + e.opus)],
  ['即兴曲', (e) => e.title.includes('即兴曲')],
  ['舞曲', (e) => /舞曲|波尔卡|玛祖卡|华尔兹|波兰舞/.test(e.title)],
]
const composers = [...new Set(library.map((e) => e.composer))].sort((a, b) =>
  a.localeCompare(b, 'zh-Hans-CN'),
)
export function Library(props: LibraryProps) {
  const { current, fav, favorite, choose, files, pick, remove, upload, storage, onExport } = props
  const [confirm, setConfirm] = useState('')
  const [exporting, setExporting] = useState(false)
  const [readyOnly, setReadyOnly] = useState(false)
  const [filter, setFilter] = useState('')
  const [tab, setTab] = useState(props.localTab ? 2 : 0),
    [kind, setKind] = useState(''),
    [cycle, setCycle] = useState(''),
    [search, setSearch] = useState(''),
    [style, setStyle] = useState(''),
    [level, setLevel] = useState(0),
    [composer, setComposer] = useState(''),
    [list, setList] = useState(0)
  const q = search.trim(),
    terms = searchTerms(q)
  const favorites = useMemo(() => new Set(fav), [fav])
  // Show the empty-query list immediately. If typing beats idle time, the
  // first search will initialize the same index synchronously.
  useEffect(() => {
    if (typeof requestIdleCallback === 'function') {
      const idle = requestIdleCallback(prepareSearchIndex)
      return () => cancelIdleCallback(idle)
    }
    const timer = window.setTimeout(prepareSearchIndex, 0)
    return () => window.clearTimeout(timer)
  }, [])
  function clearFilters() {
    setStyle('')
    setFilter('')
    setReadyOnly(false)
    setConfirm('')
    setKind('')
    setCycle('')
    setComposer('')
    setLevel(0)
    setList(0)
  }
  const selection = list === 2 ? (cycle ? beethoven[Number(cycle) - 1] : beethoven.flat()) : library
  const hits = searchEditions(terms, {
    selection,
    style,
    composer,
    collection: collections[list][1],
    level,
    favorites: tab === 1 ? favorites : undefined,
  })
  const links = external.filter((e) => matchesRow(e, terms))
  const sources = q && tab === 0 ? new Set(hits.map((h) => h.source)) : undefined
  const more = sources ? links.filter((e) => !sources.has(e[4])) : []
  const mine = searchLocal(files, terms, filter)
  const temporary = files.some((s) => s.temporary)
  const playable = files.filter((s) => s.mode === 'play').length
  const linked = new Map<string, LocalEntry>()
  for (const e of files)
    if (e.link && (!linked.has(e.link) || (linked.get(e.link)?.mode !== 'play' && e.mode === 'play')))
      linked.set(e.link, e)
  const candidates = wish.filter((row) => (!kind || row[0] === kind) && matchesRow(row, terms))
  const ready = candidates.filter(([, title]) => linked.get(title)?.mode === 'play')
  const wants = readyOnly
    ? ready
    : [...ready, ...candidates.filter(([, title]) => linked.get(title)?.mode !== 'play')]
  const nums = [hits.length, hits.length, mine.length, links.length, wants.length]
  return (
    <div className="shelf">
      <div className="tabs">
        {[
          '内置 ' + library.length,
          '收藏 ' + fav.length,
          '本地 ' + files.length,
          '外部 ' + external.length,
          '找谱 ' + wish.length,
        ].map((t, i) => (
          <button
            key={i}
            aria-pressed={tab === i}
            onClick={() => {
              setTab(i)
              setSearch('')
              clearFilters()
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="filters">
        <label className="search">
          <Search />
          <input
            autoFocus={innerWidth > 720}
            type="search"
            aria-label="搜索曲谱"
            placeholder={tab === 4 ? '曲名、歌手或动画名称' : '曲名、作曲家或作品号'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {tab < 2 && (
          <>
            <Choice
              label="按作曲家筛选"
              value={composer}
              onSelect={setComposer}
              options={namedOptions('全部作曲家', composers)}
            />
            <Choice
              label="按风格筛选"
              value={style}
              onSelect={setStyle}
              options={namedOptions('全部风格', [...new Set(library.map((e) => e.style))])}
            />
            <Choice
              label="按难度筛选"
              value={String(level)}
              onSelect={(v) => setLevel(+v)}
              options={levels.map((label, i) => ({ label, value: String(i) }))}
            />
          </>
        )}
      </div>
      {tab < 2 && (
        <div className="collections themed">
          {collections.map(([name], i) => (
            <button
              key={i}
              aria-pressed={list === i}
              onClick={() => {
                if (i === 2 || list === 2) clearFilters()
                setList(i)
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {tab < 2 && list === 2 && (
        <Choice
          className="workSelect"
          label="选择奏鸣曲"
          value={cycle}
          onSelect={setCycle}
          options={[
            { value: '', label: '全部 32 首奏鸣曲 · 102 个乐章' },
            ...beethoven.map((group, i) => ({
              value: String(i + 1),
              label:
                '第 ' +
                (i + 1) +
                ' 号 · ' +
                group[0].title.split(' · ')[0].replace(/^第 \d+ 号奏鸣曲$/, '钢琴奏鸣曲') +
                ' · ' +
                group[0].opus,
            })),
          ]}
        />
      )}
      {tab === 4 && (
        <div className="collections">
          {['', ...new Set(wish.map((w) => w[0]))].map((c) => (
            <button key={c} aria-pressed={kind === c} onClick={() => setKind(c)}>
              {c || '全部'}
            </button>
          ))}
          {(ready.length > 0 || readyOnly) && (
            <button aria-pressed={readyOnly} onClick={() => setReadyOnly((x) => !x)}>
              可直接播放 {ready.length}
            </button>
          )}
        </div>
      )}
      {tab === 2 && (
        <div className="localTools">
          <div className="collections">
            {['', 'play', 'read'].map((id, i) => (
              <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {['全部 ' + files.length, '可演奏 ' + playable, '仅阅谱 ' + (files.length - playable)][i]}
              </button>
            ))}
          </div>
          <div>
            <button
              className="outline"
              disabled={!files.length || exporting}
              onClick={async () => {
                setExporting(true)
                try {
                  await onExport()
                } finally {
                  setExporting(false)
                }
              }}
            >
              <Download />
              {exporting ? '正在备份' : '导出备份'}
            </button>
            <button className="primary" onClick={upload}>
              导入或恢复
            </button>
          </div>
        </div>
      )}
      <p className="hint">
        {tab === 4
          ? wants.length + ' 条曲名索引 · 导入自有谱即可在这里播放。曲集链接仅供检索。'
          : tab === 3
            ? '外部条目可能与内置版本重合，点击前往 Mutopia 查看来源与许可。'
            : tab === 2
              ? storage === 'loading'
                ? '正在读取本地目录…'
                : temporary || storage === 'failed'
                  ? '部分曲谱无法保存，仅本次可用。请导出备份，检查浏览器存储权限和空间。'
                  : '保存在此浏览器 · ' +
                    (files.reduce((sum, e) => sum + e.size, 0) / 1048576).toFixed(2) +
                    ' MB · 清理数据或更换浏览器前请备份。'
              : list === 6
                ? hits.length + ' 首动画及关联曲集中的古典原作或主题 · 采用历史谱本，未收录原声录音。'
                : list === 7
                  ? hits.length + ' 首适合短视频的钢琴配乐 · 按旋律选编，非热榜排名。'
                  : list === 8 || list === 9
                    ? hits.length +
                      ' 首原创钢琴曲 · 右侧直接演奏，选曲后可看原谱、跳转段落或试听副歌。'
                    : list === 3 || list === 4
                      ? hits.length + ' 首钢琴曲 · 右侧直接演奏，选曲后点「原谱」查看乐谱。'
                      : nums[tab] + ' 个曲谱 · 点击曲名查看，右侧直接播放'}
        {(q || level !== 0 || composer || style || list !== 0 || kind || readyOnly || filter) && (
          <button
            className="moreResults"
            onClick={() => {
              clearFilters()
              setSearch('')
            }}
          >
            清除筛选
          </button>
        )}
        {q && tab === 0 && mine.length > 0 && (
          <button
            className="moreResults"
            onClick={() => {
              clearFilters()
              setTab(2)
            }}
          >
            本地有 {mine.length} 份
          </button>
        )}
        {q && tab === 0 && wants.length > 0 && (
          <button
            className="moreResults"
            onClick={() => {
              clearFilters()
              setTab(4)
            }}
          >
            找谱中有 {wants.length} 项
          </button>
        )}
        {q && tab === 0 && more.length > 0 && (
          <button className="moreResults" onClick={() => setTab(3)}>
            另有 {more.length} 条外部谱源 <ArrowUpRight />
          </button>
        )}
      </p>
      <div
        className="libraryList"
        key={JSON.stringify([tab, q, level, style, composer, list, kind, cycle, readyOnly, filter])}
      >
        {!nums[tab] && (
          <div className="empty">
            {q || style || level || composer || list || kind || filter || readyOnly
              ? '未找到匹配曲谱，请尝试其他关键词或清除筛选。'
              : tab === 1
                ? '点曲名旁的心形即可收藏。'
                : '还没有导入曲谱。'}
          </div>
        )}
        {tab <= 1 &&
          hits.map((e) => (
            <div className={'songItem' + (current.id === e.id ? ' selected' : '')} key={e.id}>
              <button
                className="heart"
                aria-label={(favorites.has(e.id) ? '取消收藏' : '收藏') + e.title}
                aria-pressed={favorites.has(e.id)}
                onClick={() => favorite(e.id)}
              >
                <Heart />
              </button>
              <button className="pick" onClick={() => choose(e, hits)}>
                <span>
                  <b>
                    {e.title} {current.id === e.id && <Check />}
                  </b>
                  <small>
                    {[e.composer, e.opus, ((list === 6 || list === 3) && animeFor(e)) || e.style]
                      .filter(Boolean)
                      .join('　·　')}
                  </small>
                </span>
                <small className="level">{levels[e.level]}</small>
                <time>{fmt(e.duration)}</time>
              </button>
              <button
                className="quickPlay"
                title="直接演奏"
                aria-label={'播放 ' + e.title}
                onClick={() => choose(e, hits, true)}
              >
                <Play />
              </button>
            </div>
          ))}
        {tab === 4 &&
          wants.map(([kind, title, credit]) => {
            const entry = catalogue(kind, title, credit),
              related = linked.get(title)
            return (
              <div className="songItem wish" key={title}>
                <div>
                  <b>{title}</b>
                  <small>
                    {credit} · {kind}
                  </small>
                </div>
                <a href={entry.url} target="_blank" rel="noreferrer">
                  {entry.label}
                  <ArrowUpRight />
                </a>
                {related ? (
                  <button className="primary" onClick={() => pick(related, related.mode === 'play')}>
                    {related.mode === 'play' ? '播放' : '阅谱'}
                  </button>
                ) : (
                  <button className="outline" onClick={() => props.linkScore(title)}>
                    导入谱
                  </button>
                )}
              </div>
            )
          })}
        {tab === 3 &&
          links.map(([cn, t, op, rights, url]) => (
            <a key={url} className="pick external" href={url} target="_blank" rel="noreferrer">
              <span>
                <b>{t}</b>
                <small>
                  {[
                    cn,
                    op,
                    rights
                      .replace('Creative Commons Attribution-ShareAlike', 'CC BY-SA')
                      .replace('Creative Commons Attribution', 'CC BY'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              <ArrowUpRight />
            </a>
          ))}
        {tab === 2 &&
          mine.map((s) => (
            <div className={'songItem myScore' + (current.id === s.id ? ' selected' : '')} key={s.id}>
              {confirm === s.id ? (
                <>
                  <span>从本地曲库移除《{s.title}》？</span>
                  <button className="outline" onClick={() => setConfirm('')}>
                    取消
                  </button>
                  <button
                    className="outline removeNow"
                    onClick={() => {
                      remove(s)
                      setConfirm('')
                    }}
                  >
                    确认移除
                  </button>
                </>
              ) : (
                <>
                  <button className="pick" onClick={() => pick(s)} title={s.name}>
                    <span>
                      <b>{s.title}</b>
                      <small>
                        {[
                          s.temporary ? '仅本次' : s.category,
                          s.name.split('.').pop()?.toUpperCase(),
                          s.mode === 'play' ? s.tracks + ' 轨 · ' + fmt(s.duration) : '仅阅谱',
                          s.name !== s.title ? s.name : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </span>
                  </button>
                  {s.mode === 'play' && (
                    <button
                      className="quickPlay"
                      title="直接演奏"
                      aria-label={'播放 ' + s.title}
                      onClick={() => pick(s, true)}
                    >
                      <Play />
                    </button>
                  )}
                  <button aria-label={'下载 ' + s.title} title="下载原文件" onClick={() => onExport(s)}>
                    <Download />
                  </button>
                  <button
                    aria-label={'移除 ' + s.title}
                    title="从本地曲库移除"
                    onClick={() => setConfirm(s.id)}
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </div>
          ))}
      </div>
    </div>
  )
}
export function Practice({ t, close }: { t: Transport; close: () => void }) {
  const bars = t.song.bars,
    current = barAt(t.song, t.position)
  const [first, setFirst] = useState(t.section ? barAt(t.song, t.section.a) + 1 : current + 1)
  const [last, setLast] = useState(
    t.section ? barAt(t.song, t.section.b - 0.001) + 1 : Math.min(current + 4, bars.length),
  )
  const a = bars[first - 1]?.start,
    b = bars[last - 1]?.end
  const valid = b > a + 0.05 && first <= last
  return (
    <div className="content">
      <p>从起始小节的第一拍，到结束小节的最后一拍。反复段按演奏顺序计数。</p>
      <div className="ab">
        <label>
          起始小节 A
          <input
            type="number"
            min="1"
            max={bars.length}
            value={first || ''}
            onChange={(e) => setFirst(+e.target.value)}
          />
          <button onClick={() => setFirst(current + 1)}>用当前小节</button>
        </label>
        <label>
          结束小节 B
          <input
            type="number"
            min="1"
            max={bars.length}
            value={last || ''}
            onChange={(e) => setLast(+e.target.value)}
          />
          <button onClick={() => setLast(current + 1)}>用当前小节</button>
        </label>
      </div>
      <p role="status">
        {valid
          ? fmt(a) + ' – ' + fmt(b) + '　共 ' + (last - first + 1) + ' 小节'
          : '请选择 1 至 ' + bars.length + ' 内的有效区间。'}
      </p>
      <div className="endButtons">
        <button
          onClick={() => {
            t.setLoop(false)
            close()
          }}
        >
          清除循环
        </button>
        <button
          className="primary"
          disabled={!valid}
          onClick={() => {
            t.setLoop(true, { a, b })
            t.seek(a, true)
            close()
          }}
        >
          循环演奏
        </button>
      </div>
    </div>
  )
}
export function Mixer({ t, done }: { t: Transport; done: () => void }) {
  const song = t.song,
    all = song.tracks.map((_, i) => i)
  const [enabled, change] = useState(all.filter((i) => !t.muted.has(i)))
  return (
    <div className="content">
      <p>
        {song.tracks.length} 条音轨 · {song.notes.length.toLocaleString()} 个音符 · {fmt(song.duration)}
      </p>
      {song.warnings.map((w) => (
        <p key={w}>{w}</p>
      ))}
      <div className="mix">
        {song.tracks.map((tr, i) => (
          <label key={i}>
            <input
              type="checkbox"
              checked={enabled.includes(i)}
              onChange={(e) => change(e.target.checked ? [...enabled, i] : enabled.filter((x) => x !== i))}
            />
            <span>
              {tr.hand ? (tr.hand === 'left' ? '左手' : '右手') + ' · ' : ''}
              {tr.name}
            </span>
            <button onClick={() => change([i])}>独奏</button>
          </label>
        ))}
      </div>
      <div className="endButtons">
        <button onClick={() => change(all)}>全选</button>
        <button
          className="primary"
          disabled={!enabled.length}
          onClick={() => {
            t.select(enabled)
            done()
          }}
        >
          应用音轨
        </button>
      </div>
    </div>
  )
}
export function Settings({
  t,
  update,
  follow,
  setFollow,
  remember,
  save,
  clear,
}: {
  t: Transport
  update: () => void
  follow: boolean
  setFollow: (v: boolean) => void
  remember: boolean
  save: (v: boolean) => void
  clear: () => void
}) {
  const piano = t.piano,
    m = piano.midi
  const [msg, notify] = useState(''),
    [offline, cache] = useState('')
  const available = import.meta.env.PROD && !portable && 'serviceWorker' in navigator
  async function offlineAction(remove = false) {
    try {
      cache('处理中…')
      const sw = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) => setTimeout(reject, 6000)),
      ])
      if (new URL('./', location.href).href !== sw.scope) throw Error()
      if (!sw.active || !sw.active.scriptURL.endsWith('/sw.js')) throw Error()
      const port = new MessageChannel()
      port.port1.onmessage = (e) => cache(e.data)
      sw.active.postMessage(remove ? 'clear' : 'store', [port.port2])
    } catch {
      cache('离线缓存不可用，请使用独立版或在安全连接下重试。')
    }
  }
  return (
    <div className="content">
      <h3 className="audition">
        三角钢琴 · Yamaha C5
        {!m.output && (
          <button
            className="outline"
            onClick={() => void piano.audition().catch(() => notify('试听失败，请检查音频权限和音源'))}
          >
            <Music2 />
            试听 C4
          </button>
        )}
      </h3>
      <div className="quality colors">
        {(Object.keys(colors) as Color[]).map((key) => (
          <button
            key={key}
            aria-pressed={piano.color === key}
            onClick={() => {
              piano.setColor(key)
              update()
            }}
          >
            {colors[key].name}
            <small>{colors[key].detail}</small>
          </button>
        ))}
      </div>
      <h3>采样层数</h3>
      <div className="quality layers">
        {([1, 3, 5, 16] as Quality[]).map((q) => (
          <button
            key={q}
            aria-pressed={piano.quality === q}
            onClick={() => {
              piano.quality = q
              update()
            }}
          >
            {q === 1 ? '轻量' : q === 3 ? '标准' : q === 5 ? '细腻' : '完整'} · {q} 层
          </button>
        ))}
      </div>
      <p>5 层和 16 层含离键、踏板与共鸣声。越靠近琴键前端，触键力度越大。内存较小时建议选择 5 层。</p>
      <label className="setting">
        弹奏力度
        <input
          type="range"
          min="10"
          max="127"
          value={piano.strength}
          onChange={(e) => {
            piano.strength = +e.target.value
            update()
          }}
        />
        <b>{piano.strength}</b>
      </label>
      <label className="setting">
        空间混响
        <input
          type="range"
          min="0"
          max="55"
          value={Math.round(piano.room * 100)}
          onChange={(e) => {
            piano.setRoom(+e.target.value / 100)
            update()
          }}
        />
        <b>{Math.round(piano.room * 100)}%</b>
      </label>
      {piano.quality >= 5 &&
        (
          [
            ['resonance', '琴弦共鸣'],
            ['manualMechanical', '手弹机械声'],
            ['autoMechanical', '自动演奏机械声'],
          ] as const
        ).map(([field, label]) => (
          <label className="setting" key={field}>
            {label}
            <input
              aria-label={label}
              type="range"
              min="0"
              max="100"
              value={Math.round(piano[field] * 100)}
              onChange={(e) => {
                piano[field] = +e.target.value / 100
                update()
              }}
            />
            <b>{Math.round(piano[field] * 100)}%</b>
          </label>
        ))}
      {piano.quality >= 5 && (
        <p>手弹时可听到轻微的松键和踏板声。自动演奏默认关闭松键声，保留琴弦共鸣和自然余音。</p>
      )}
      <label className="check">
        <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
        播放时自动跟随音区
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={t.expressive}
          onChange={(e) => {
            t.expressive = e.target.checked
            update()
          }}
        />
        为等力度的内置曲目添加强弱变化
      </label>
      <p>按节拍、乐句与高低声部调节力度。关闭后播放原始力度，已带力度变化的版本和本地谱不受影响。</p>
      <h3>MIDI 设备</h3>
      {!m.access ? (
        <>
          <p>可接入力度键盘，或将演奏送至电钢琴。外接输出使用设备自身音量和音色，网页音色将静音。</p>
          <button
            className="outline"
            onClick={async () => {
              try {
                await piano.enable()
                await m.connect()
                notify('已取得设备权限')
              } catch (e) {
                notify((e as Error).message)
              }
            }}
          >
            连接 MIDI 设备
          </button>
        </>
      ) : (
        <>
          <div className="setting">
            输入
            <Choice
              label="MIDI 输入"
              value={m.input?.id || ''}
              onSelect={(v) => {
                piano.allUp()
                m.setInput(v)
                update()
              }}
              options={[
                { label: '不连接', value: '' },
                ...Array.from(m.access.inputs.values(), (d) => ({ value: d.id, label: d.name || d.id })),
              ]}
            />
          </div>
          <div className="setting">
            输出
            <Choice
              label="MIDI 输出"
              value={m.output?.id || ''}
              onSelect={(v) => {
                t.pause()
                piano.allUp()
                m.setOutput(v)
                update()
              }}
              options={[
                { label: '网页钢琴', value: '' },
                ...Array.from(m.access.outputs.values(), (d) => ({ value: d.id, label: d.name || d.id })),
              ]}
            />
          </div>
          <button
            className="outline"
            onClick={() => {
              piano.allUp()
              t.pause()
            }}
          >
            停止所有发声
          </button>
        </>
      )}
      <p role="status">{msg}</p>
      <h3>偏好与离线</h3>
      <label className="check">
        <input type="checkbox" checked={remember} onChange={(e) => save(e.target.checked)} />
        在本机记住设置和收藏
      </label>
      <p>
        采样解码约 {(piano.memory / 1048576).toFixed(1)} MiB，目标上限 {piano.budget / 1048576} MiB。
        {portable ? '本文件已包含内置曲谱与音源。' : '完整离线资源约 182 MB。'}
        本地导入文件不上传。
      </p>
      <div className="inline">
        {available && (
          <>
            <button className="outline" onClick={() => offlineAction()}>
              离线保存
            </button>
            <button onClick={() => offlineAction(true)}>清除离线缓存</button>
          </>
        )}
        <button
          onClick={() => {
            piano.clear()
            update()
          }}
        >
          释放采样
        </button>
        <button onClick={clear}>重置偏好与收藏</button>
      </div>
      <p role="status">{offline}</p>
    </div>
  )
}
export function About({ song }: { song: Song }) {
  const item = library.find((e) => e.id === song.id)
  const [notice, setNotice] = useState('')
  return (
    <div className="content">
      <h3>
        <Music2 /> {song.title}
      </h3>
      {item ? (
        <>
          <p>
            {item.writer} · {item.name} · {item.opus}
          </p>
          <p>
            {originalTune(item) ? (
              <>
                {item.edition}，为弦间创作的 AI 原创曲。{item.transcription}点「原谱」查看双手谱与段落标注。
              </>
            ) : (
              <>
                {' '}
                版本为 {item.edition}。{item.transcription}　
                <a href={item.source} target="_blank" rel="noreferrer">
                  查看谱本来源
                </a>
                {item.rights.startsWith('CC BY') && (
                  <a href={item.reference} target="_blank" rel="noreferrer">
                    　{item.rights} 许可
                  </a>
                )}
              </>
            )}
          </p>
        </>
      ) : (
        <p>用户本地导入 · 可在曲谱库的「本地」中管理和备份。</p>
      )}
      <h3>音符瀑布</h3>
      <p>
        音条落到琴键时按下，尾端落到底时松开。左手为暖金色，右手随场景变色。点画面可跳到对应时间，点右上角四角图标可进入沉浸模式，按
        Esc 退出。「纯净」会关闭星空与粒子。
      </p>
      <h3>阅谱与练琴</h3>
      <p>
        点击练习谱跳到该音组。练习谱按起音事件简化排版，节奏、升降记号、连线和分谱可能与原版有差异。演奏以数字谱的版本为准，部分反复或装饰可能省略。需要原始排版时打开「原谱」。左右手依上下谱表或声部划分，跨手处以原谱为准。
      </p>
      <p>
        用 A S D F G H J K 弹白键，W E T Y U 弹黑键。按住 Shift 延音。播放时可自己合奏，切出网页会自动暂停。
      </p>
      <h3>音源与资料</h3>
      <p>
        Salamander Grand Piano V3 · Alexander Holm ·{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">
          CC BY 3.0
        </a>
        。来自{' '}
        <a href="https://github.com/darosh/samples-piano" target="_blank" rel="noreferrer">
          Jan Forst 的采样包
        </a>
        ，采用十六层力度与机械声，裁剪、淡出并转码为 MP3。
      </p>
      <p>
        巴赫 BWV 846 按 Kroll 1866 年版录入，力度和速度为演奏设置。《土耳其进行曲》据 1878
        年版录入。月光三个乐章与其他新增的贝多芬奏鸣曲乐章据 1915 年 Durand 版与 Craig Stuart Sapp
        的转录制作，速度、踏板与装饰音有演奏性处理。华语传唱和流行旋律新编配采用 1804 年《Travels in
        China》、1884 年《中国音乐》、1868 年奥德韦原歌、1923 年歌集与 19 世纪卡农抄本。另据 1920
        年《曲调工尺大观》及 1824 至 1925
        年的民歌集和古典乐谱编配，保留扫描谱页供对照。工尺谱的节拍、伴奏与反复经过整理，动漫关联曲采用历史曲调。其余内置曲目选用
        Mutopia 标明为公有领域或采用 CC BY、CC BY-SA 许可的数字转录。各版本的署名和许可见当前曲目来源及第三方许可。外部目录仅提供检索和来源链接。难度按练习特点估计。
      </p>
      <button
        className="outline"
        onClick={async () => {
          try {
            setNotice(new TextDecoder().decode(await bytes('NOTICE.txt')))
          } catch {
            setNotice('许可文件暂不可用，请检查网络后重试。')
          }
        }}
      >
        第三方许可
      </button>
      {notice && <pre>{notice}</pre>}
    </div>
  )
}
