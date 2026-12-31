import { Speed } from './ui/Choice'
import { useMemo, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Upload,
  SlidersHorizontal,
  Info,
  FileMusic,
  AudioLines,
  Music2,
  ListMusic,
  Repeat,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Heart,
  LoaderCircle,
  ScanLine,
  Layers3,
  NotebookTabs,
} from 'lucide-react'
import { Transport } from './audio/transport'
import { Piano } from './audio/piano'
import { prelude } from './music/prelude'
import { lower, activeNotes, barAt, bpmAt, clamp, fmt, keyName, type Song } from './music/model'
import { groupFor, pageFor, sectionsFor } from './library/series'
import { library, readEdition, type Edition } from './library'
import {
  archive,
  download,
  forget,
  listLocal,
  localFile,
  reopen,
  saveImport,
  storeMix,
  unpack,
  type LocalEntry,
  type ImportItem,
} from './library/local'
import { portable } from './assets'
import { SceneControls } from './ui/SceneControls'
import { scenes, type Scene } from './ui/sky'
import { Score } from './ui/Score'
import { HarmonyLens } from './ui/HarmonyLens'
import { Keyboard } from './ui/Keyboard'
import { About, Library, Mixer, Modal, Practice, Settings } from './ui/Dialogs'
import { Reader, type DocumentData } from './ui/Reader'
import './studio.css'
import './instrument.css'
import './stage.css'
import { colors, defaultMechanics, readMechanics } from './audio/acoustics'

const prefKey = 'xianjian.settings.1'
function settings() {
  try {
    const d = JSON.parse(localStorage.getItem(prefKey) || 'null')
    if (d && Array.isArray(d.fav) && [1, 3, 5, 16].includes(d.quality)) return d
  } catch {}
}
const pref = settings()
const piano = new Piano(),
  t = new Transport(piano, prelude())
if (pref) {
  t.expressive = pref.expressive ?? true
  piano.quality = pref.quality
  if (Object.hasOwn(colors, pref.color)) piano.setColor(pref.color)
  Object.assign(piano, readMechanics(pref))
  piano.resonance = clamp(pref.resonance ?? 0.58, 0, 1)
  piano.setRoom(clamp(pref.room || 0, 0, 0.55))
  piano.setVolume(clamp(pref.volume || 0, 0, 1))
  piano.strength = clamp(pref.strength || 78, 1, 127)
}
const setSpeed = (n: number) => t.setSpeed(n)
const titles = {
  shelf: '曲谱库',
  settings: '演奏设置',
  practice: '分段循环',
  mixer: '选择音轨',
  about: '关于弦间',
  reader: '原谱',
  import: '导入乐谱',
}
type Panel = keyof typeof titles
const pct = (f: number) => ({
  background:
    'linear-gradient(to right,var(--amber) ' +
    f * 100 +
    '%,var(--rail) ' +
    f * 100 +
    '%) center / 100% 4px no-repeat',
})
function App() {
  const [, revision] = useState(0),
    redraw = useCallback(() => revision((x) => x + 1), [])
  const [panel, show] = useState<Panel>(),
    [doc, setDoc] = useState<DocumentData>()
  const [view, setView] = useState<'sheet' | 'roll'>(pref?.view === 'sheet' ? 'sheet' : 'roll'),
    [scene, changeScene] = useState<Scene>(pref && Object.hasOwn(scenes, pref.scene) ? pref.scene : 'polar'),
    [immersive, expand] = useState(false),
    [harmony, setHarmony] = useState(false),
    [remember, save] = useState(!!pref),
    [follow, setFollow] = useState<boolean>(pref?.follow ?? true)
  const [hotkeys, enableKeys] = useState<boolean>(pref?.hotkeys ?? true),
    [fav, setFav] = useState<string[]>(pref?.fav ?? [])
  const [cyclePlay, setCyclePlay] = useState(false)
  const [midiRoll, setMidiRoll] = useState(false)
  const attached = useRef('')
  const [localTab, setLocalTab] = useState(false)
  const [files, setFiles] = useState<LocalEntry[]>([])
  const [storage, setStorage] = useState<'loading' | 'ok' | 'failed'>('loading')
  useEffect(() => {
    let live = true
    listLocal()
      .then((items) => {
        if (!live) return
        setFiles((old) =>
          [...old, ...items.filter((e) => !old.some((x) => x.id === e.id))].sort(
            (a, b) => b.created - a.created,
          ),
        )
        setStorage('ok')
      })
      .catch(() => {
        if (live) setStorage('failed')
      })
    return () => {
      live = false
    }
  }, [])
  const [toast, hint] = useState(''),
    [working, wait] = useState(''),
    [ready, signal] = useState(false)
  const file = useRef<HTMLInputElement>(null),
    lastVolume = useRef(0.75),
    timer = useRef(0),
    request = useRef(0),
    scrub = useRef(false)
  const notify = useCallback((msg: string) => {
    hint(msg)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => hint(''), 4000)
  }, [])
  const run = useCallback(() => {
    if (t.running) t.pause()
    else void t.play()
  }, [])
  function open(which: Panel) {
    piano.allUp()
    t.pause()
    hint('')
    if (which !== 'reader') setDoc(undefined)
    setLocalTab(false)
    show(which)
  }
  function close() {
    show(undefined)
    setDoc(undefined)
  }
  function read(item: DocumentData) {
    piano.allUp()
    hint('')
    if (item.file) t.pause()
    setDoc(item)
    show('reader')
  }
  function activate(song: Song, entry?: LocalEntry, direct = false) {
    const oldGroup = groupFor(t.song.id)
    t.change(song)
    if (!oldGroup || oldGroup !== groupFor(song.id)) setCyclePlay(false)
    piano.allUp()
    setMidiRoll(!!song.file && !song.xml)
    if (song.readOnly || (view === 'sheet' && (!song.file || song.xml))) expand(false)
    close()
    if (song.readOnly && song.xml) read({ name: song.title, xml: song.xml })
    else if (song.file) {
      if (entry?.enabled?.length) t.select(entry.enabled)
      if (direct) {
        if (!document.hidden) void t.play()
      } else show('mixer')
    }
  }
  function favorite(id: string) {
    setFav((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]))
  }
  async function load<T>(label: string, fn: () => Promise<T>, done: (v: T) => void) {
    const job = ++request.current
    wait(label)
    close()
    t.pause()
    piano.allUp()
    try {
      const result = await fn()
      if (job === request.current) done(result)
    } catch (e) {
      if (job === request.current) notify((e as Error).message || '读取失败，已保留原曲')
    } finally {
      if (job === request.current) wait('')
    }
  }
  const [queue, setQueue] = useState(library)
  function choose(e: Edition, items: Edition[] = library, resume = false) {
    if (resume) void piano.enable().catch(() => {})
    const continueReading = resume && panel === 'reader' && doc?.pdf
    void load(
      '读取 ' + e.title,
      () => readEdition(e),
      (song) => {
        setQueue(items.length > 1 ? items : library)
        activate(song)
        if (continueReading) read({ name: song.title, pdf: 'scores/' + e.id + '.pdf', page: 1 })
        if (resume && !document.hidden) void t.play()
      },
    )
  }
  function stepSong(j: number) {
    if (t.song.file) {
      const playable = files.filter((x) => x.mode === 'play')
      const i = playable.findIndex((x) => x.id === t.song.id)
      if (i >= 0) pickLocal(playable[(i + j + playable.length) % playable.length], t.running)
      return
    }
    const list =
      (cyclePlay ? groupFor(t.song.id) : undefined) ??
      (queue.some((x) => x.id === t.song.id) ? queue : library)
    const i = list.findIndex((x) => x.id === t.song.id)
    const entry = list[(i + j + list.length) % list.length]
    choose(entry, list, t.running)
  }
  function pickLocal(e: LocalEntry, direct = false) {
    if (direct) void piano.enable().catch(() => {})
    void load(
      '打开本地乐谱',
      () => reopen(e),
      (result) => {
        if (result.song) activate(result.song, e, direct)
        else read({ name: e.title, file: result.file })
      },
    )
  }
  async function removeLocal(e: LocalEntry) {
    try {
      await forget(e)
      setFiles((xs) => xs.filter((x) => x.id !== e.id))
      if (t.song.id === e.id) {
        t.change(prelude())
        expand(false)
      }
    } catch {
      notify('未能移除，原文件已保留')
    }
  }
  async function exportLocal(e?: LocalEntry) {
    try {
      if (e) download(await localFile(e), e.name)
      else download(await archive(files), '弦间本地曲库-' + new Date().toISOString().slice(0, 10) + '.xjp')
    } catch {
      notify('无法导出，请检查本地存储或逐项下载')
    }
  }
  function saveMix() {
    const e = files.find((x) => x.id === t.song.id)
    if (!e) return
    const enabled = t.song.tracks.map((_, i) => i).filter((i) => !t.muted.has(i))
    setFiles((xs) => xs.map((x) => (x.id === e.id ? { ...x, enabled } : x)))
    void storeMix(e, enabled).catch(() => notify('音轨设置仅本次生效'))
  }
  function importMany(list: FileList | null) {
    const all = Array.from(list ?? [])
    const title = attached.current
    attached.current = ''
    if (!all.length) return
    const restoring = all.some((f) => /\.xjp$/i.test(f.name))
    void load(
      '正在保存本地乐谱',
      async () => {
        const inputs: ImportItem[] = []
        for (const file of all) {
          if (/\.xjp$/i.test(file.name)) inputs.push(...(await unpack(file)))
          else inputs.push({ file, link: all.length === 1 ? title : undefined })
        }
        const batch = new Map<string, LocalEntry>(),
          errors: string[] = []
        let single: Awaited<ReturnType<typeof saveImport>> | undefined
        for (const [i, item] of inputs.entries()) {
          if (inputs.length > 1) wait('保存第 ' + (i + 1) + ' / ' + inputs.length + ' 份乐谱')
          try {
            const result = await saveImport(item)
            if (!restoring && inputs.length === 1) single = result
            batch.set(result.entry.id, result.entry)
          } catch (err) {
            if (inputs.length === 1) throw err
            errors.push(item.file.name)
          }
        }
        if (!batch.size) throw Error('未能导入，请检查曲谱文件')
        return { batch, errors, single }
      },
      ({ batch, errors, single }) => {
        const entries = Array.from(batch.values())
        setFiles((old) => [...entries, ...old.filter((x) => !batch.has(x.id))])
        const temporary = entries.filter((x) => x.temporary).length
        if (!temporary) setStorage('ok')
        if (single?.song) activate(single.song, single.entry)
        else if (single?.file) read({ name: single.entry.title, file: single.file })
        else {
          setLocalTab(true)
          show('shelf')
        }
        const report = [
          temporary ? temporary + ' 份未能写入，当前页可用，请导出备份' : '',
          errors.length ? '未导入 ' + errors.length + ' 份 · ' + errors.slice(0, 2).join('、') : '',
        ]
          .filter(Boolean)
          .join('。')
        if (report) notify(report)
        else if (!single) notify('已保存 ' + entries.length + ' 份本地曲谱')
      },
    )
  }
  const volume = piano.volume,
    room = piano.room,
    quality = piano.quality,
    color = piano.color,
    manualMechanical = piano.manualMechanical,
    autoMechanical = piano.autoMechanical,
    resonance = piano.resonance,
    strength = piano.strength,
    expressive = t.expressive
  useEffect(() => {
    try {
      if (remember)
        localStorage.setItem(
          prefKey,
          JSON.stringify({
            volume,
            room,
            quality,
            color,
            manualMechanical,
            autoMechanical,
            resonance,
            strength,
            expressive,
            hotkeys,
            view,
            scene,
            follow,
            fav,
          }),
        )
      else localStorage.removeItem(prefKey)
    } catch {
      if (remember) notify('浏览器未允许保存，偏好只在本页有效')
    }
  }, [
    remember,
    view,
    scene,
    volume,
    room,
    quality,
    color,
    manualMechanical,
    autoMechanical,
    resonance,
    strength,
    expressive,
    hotkeys,
    follow,
    fav,
    notify,
  ])
  useEffect(() => {
    piano.error = t.onError = notify
    t.onChange = piano.update = redraw
    piano.midi.onChange = (lost) => {
      if (lost) {
        t.pause()
        piano.allUp()
        notify('MIDI 设备已断开')
      }
      redraw()
    }
    void piano
      .preload()
      .then(() => signal(true))
      .catch(() => notify('音源预加载未完成，点按琴键会重试'))
    const hide = () => {
      if (document.hidden) {
        t.pause()
        piano.allUp()
      }
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', () => {
      t.pause()
      piano.allUp()
    })
    return () => document.removeEventListener('visibilitychange', hide)
  }, [notify, redraw])
  useEffect(() => {
    if (t.status !== 'playing') return
    let id = 0,
      stamp = 0
    const draw = (now: number) => {
      if (now - stamp >= 24) {
        redraw()
        stamp = now
      }
      id = requestAnimationFrame(draw)
    }
    id = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(id)
  }, [t.status, redraw])
  const song = t.song,
    e = library.find((x) => x.id === song.id),
    time = t.position,
    bar = barAt(song, time),
    meter = song.bars[bar]
  const roll = !song.readOnly && (view === 'roll' || (midiRoll && !!song.file))
  useEffect(() => {
    if (!immersive || panel) return
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) expand(false)
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [immersive, panel])
  const playing = t.status === 'playing',
    active = playing ? activeNotes(song, time).filter((n) => !t.muted.has(n.track)) : []
  const canSplit =
    song.tracks.some((x) => x.hand === 'left') &&
    song.tracks.some((x) => x.hand === 'right') &&
    song.tracks.every((x) => x.hand)
  const section = t.section
  const passages = sectionsFor(song.id)
  const currentPart = passages?.findLast((x) => x.bar <= bar + 1)
  const refrain =
    passages?.find((x) => x.name.startsWith('副歌') && x.bar > bar + 1) ??
    passages?.find((x) => x.name === '副歌')
  const group = groupFor(song.id)
  const autoPage = pageFor(song.id, meter.printed)
  useEffect(() => {
    t.onFinish = () => {
      if (!cyclePlay || !group || document.hidden) return
      const next = group[group.findIndex((x) => x.id === song.id) + 1]
      if (next) choose(next, group, true)
      else setCyclePlay(false)
    }
    return () => {
      t.onFinish = () => {}
    }
  }, [cyclePlay, song, group, panel, doc])
  const fingers = piano.manual.join(',')
  const highlight = active.map((n) => n.pitch + '-' + n.track).join(',')
  const cursor = lower(song.notes, time + 0.001, (n) => n.at)
  const notation = useMemo(
    () => <Score song={song} muted={t.muted} playing={playing} time={time} jump={(x) => t.seek(x)} />,
    [song, playing, bar, cursor, highlight, t.muted],
  )
  const keyboard = useMemo(
    () => (
      <Keyboard
        piano={piano}
        roll={roll ? t : undefined}
        scene={scene}
        active={active}
        ready={ready}
        openSettings={() => open('settings')}
        follow={follow}
        open={!!panel}
        run={run}
        hotkeys={hotkeys}
        setHotkeys={enableKeys}
      />
    ),
    [
      ready,
      roll,
      scene,
      song,
      playing,
      t.muted,
      playing ? 0 : time,
      follow,
      panel,
      run,
      hotkeys,
      fingers,
      highlight,
      piano.sustain,
      piano.lastStrike,
      color,
      piano.midi.output,
    ],
  )
  function hand(which?: string) {
    return song.tracks.map((z, i) => (!which || z.hand === which ? i : -1)).filter((i) => i >= 0)
  }
  function changeVolume(v: number) {
    if (v > 0) lastVolume.current = v
    piano.setVolume(v)
    redraw()
  }
  function resume() {
    if (scrub.current) {
      scrub.current = false
      if (t.position < song.duration) void t.play()
    }
  }
  function reset() {
    t.expressive = true
    setFav([])
    save(false)
    setView('roll')
    changeScene('polar')
    enableKeys(true)
    setFollow(true)
    piano.strength = 78
    piano.quality = matchMedia('(max-width: 768px)').matches ? 5 : 16
    piano.setColor('concert')
    piano.resonance = 0.58
    Object.assign(piano, defaultMechanics)
    changeVolume(0.75)
  }
  function upload(title?: unknown) {
    attached.current = typeof title === 'string' ? title : ''
    if (file.current) {
      file.current.multiple = !attached.current
      file.current.accept =
        '.midi,.mid,.musicxml,.xml,.mxl,.pdf,.png,.jpg,.jpeg,.webp' + (attached.current ? '' : ',.xjp')
    }
    file.current?.click()
  }
  const [drag, setDrag] = useState(false)
  return (
    <div
      className={'app' + (roll ? ' rolling' : '') + (roll && immersive ? ' immersed' : '')}
      data-scene={scene}
      style={
        { '--left-note': scenes[scene].left, '--right-note': scenes[scene].right } as React.CSSProperties
      }
      onDragOver={(ev) => {
        ev.preventDefault()
        setDrag(true)
      }}
      onDragLeave={(ev) => {
        if (!ev.relatedTarget) setDrag(false)
      }}
      onDrop={(ev) => {
        ev.preventDefault()
        setDrag(false)
        attached.current = ''
        importMany(ev.dataTransfer.files)
      }}
    >
      <header className="mast">
        <div className="wrap">
          <div className="brand">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <path
                stroke="currentColor"
                strokeWidth="3.6"
                d="M4 12v20m7-14v12m7-20v18m7-24v14m0 4v4m7-24v22"
              />
            </svg>
            弦间 <span>PIANO STUDIO</span>
          </div>
          <nav>
            <button className="shelfButton" aria-label="曲谱库" onClick={() => open('shelf')}>
              <BookOpen />
              曲谱库 <small>{library.length}</small>
            </button>
            <button onClick={() => open('import')}>
              <Upload />
              导入<span>乐谱</span>
            </button>
            <i />
            <button aria-label="演奏设置" title="演奏设置" onClick={() => open('settings')}>
              <SlidersHorizontal />
            </button>
            <button aria-label="帮助与来源" title="帮助与来源" onClick={() => open('about')}>
              <Info />
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <div className="current">
            <div>
              <h1 title={song.title}>{song.title}</h1>
              {e && (
                <button
                  className="heart"
                  aria-label="收藏当前曲目"
                  aria-pressed={fav.includes(e.id)}
                  onClick={() => favorite(e.id)}
                >
                  <Heart />
                </button>
              )}
            </div>
            <p>
              {[
                song.composer,
                e?.opus,
                currentPart?.name ?? e?.style,
                song.file ? (files.find((x) => x.id === song.id)?.temporary ? '仅本次可用' : '已存本地') : '',
              ]
                .filter(Boolean)
                .join('　 /　 ')}
            </p>
          </div>
          <div className="views">
            {(e || (song.file && !song.readOnly && files.filter((x) => x.mode === 'play').length > 1)) && (
              <div className="browse">
                {[-1, 1].map((n) => (
                  <button
                    aria-label={n < 0 ? '上一首' : '下一首'}
                    title={n < 0 ? '上一首' : '下一首'}
                    disabled={!!working}
                    key={n}
                    onClick={() => stepSong(n)}
                  >
                    {n < 0 ? <ChevronLeft /> : <ChevronRight />}
                  </button>
                ))}
              </div>
            )}
            {(e || song.xml) && (
              <button
                className="original"
                onClick={() =>
                  read({
                    name: song.title,
                    pdf: e ? 'scores/' + e.id + '.pdf' : undefined,
                    page: autoPage ?? (e?.id === '846' ? 3 : 1),
                    xml: song.xml,
                  })
                }
              >
                <NotebookTabs />
                原谱
              </button>
            )}
            <button
              className="harmonyToggle"
              title="和声透镜 · 按完整谱面分析当前小节"
              aria-pressed={harmony}
              disabled={!!song.readOnly}
              onClick={() => setHarmony(!harmony)}
            >
              <ListMusic />
              和声
            </button>
            <div className="switch">
              <button
                aria-pressed={!roll}
                disabled={!!song.readOnly}
                onClick={() => {
                  setMidiRoll(false)
                  expand(false)
                  setView('sheet')
                }}
              >
                <Music2 />
                练习谱
              </button>
              <button aria-pressed={roll} disabled={!!song.readOnly} onClick={() => setView('roll')}>
                <AudioLines />
                瀑布流
              </button>
            </div>
          </div>
        </div>
        <section className="player" aria-label="自动演奏">
          <div className="paper">
            <div className="ruler" data-album={passages ? true : undefined}>
              <div className="markers">
                <span>
                  <span className="barLabel">第 </span>
                  <b>{bar + 1}</b> / {song.bars.length}
                  <span className="barLabel"> 小节</span>
                </span>
                <i />
                <span>
                  {meter.top}/{meter.bottom} 拍
                </span>
                <i />
                <span className="bpm">♩ = {Math.round(bpmAt(song, time) * t.speed)}</span>
              </div>
              {roll && fingers && piano.lastStrike && (
                <output className="noteInfo">
                  {[...new Set(piano.manual)]
                    .sort((a, b) => a - b)
                    .slice(0, 5)
                    .map(keyName)
                    .join(' ')}
                  　力度 {piano.lastStrike.velocity}
                </output>
              )}
              <div className="parts">
                {passages && !refrain && (
                  <select
                    className="storyJump"
                    aria-label="跳转故事段落"
                    value=""
                    onChange={(event) => {
                      const start = song.bars[Number(event.currentTarget.value) - 1].start
                      if (t.loop) {
                        t.pause()
                        t.setLoop(false)
                      }
                      t.seek(start, true)
                    }}
                  >
                    <option value="" disabled>段落 · {currentPart?.name}</option>
                    {passages.map((part) => (
                      <option key={part.bar} value={part.bar}>
                        {part.name} · 第 {part.bar} 小节
                      </option>
                    ))}
                  </select>
                )}
                {refrain && (
                  <button
                    className="chain"
                    title={'从第 ' + refrain.bar + ' 小节开始演奏' + refrain.name}
                    onClick={() => {
                      if (t.loop) {
                        t.pause()
                        t.setLoop(false)
                      }
                      t.seek(song.bars[refrain.bar - 1].start, true)
                    }}
                  >
                    {refrain.name === '副歌' ? '听副歌' : '听第二遍'}
                  </button>
                )}
                {group && (
                  <button
                    className="chain"
                    title={passages ? '从当前曲目播到本辑最后一首' : '从当前乐章播到本曲最后一个乐章'}
                    aria-pressed={cyclePlay}
                    onClick={() => {
                      setCyclePlay(!cyclePlay)
                      if (!cyclePlay && t.loop) t.setLoop(false)
                    }}
                  >
                    {passages ? '专辑连播' : '乐章连播'}
                  </button>
                )}
                {canSplit &&
                  [undefined, 'left', 'right'].map((id, i) => {
                    const on =
                      hand(id).length === song.tracks.length - t.muted.size &&
                      hand(id).every((j) => !t.muted.has(j))
                    return (
                      <button key={i} className={id} aria-pressed={on} onClick={() => t.select(hand(id))}>
                        {['双手', '左手', '右手'][i]}
                      </button>
                    )
                  })}
                <button aria-label="选择音轨" title="选择音轨" onClick={() => open('mixer')}>
                  <Layers3 />
                  {!canSplit && '音轨'}
                </button>
              </div>
              {roll && (
                <SceneControls scene={scene} change={changeScene} immersive={immersive} expand={expand} />
              )}
            </div>
            {harmony && !song.readOnly && <HarmonyLens song={song} bar={bar} />}
            {song.readOnly ? <p className="readOnly">{song.warnings.join(' ')}</p> : roll ? null : notation}
          </div>
          <div className="transport">
            <div className="actions">
              <button title="回到开头" aria-label="回到开头" onClick={() => t.seek(t.region.a)}>
                <SkipBack fill="currentColor" />
              </button>
              <button
                className="play"
                disabled={!!song.readOnly || !!working}
                onClick={run}
                aria-label={t.running ? '暂停' : '自动演奏'}
                title={t.running ? '暂停' : '自动演奏'}
              >
                {t.status === 'loading' ? (
                  <LoaderCircle className="spin" />
                ) : playing ? (
                  <Pause fill="currentColor" />
                ) : (
                  <Play fill="currentColor" />
                )}
              </button>
              <span className="sr" role="status">
                {t.status === 'loading'
                  ? '正在准备音源'
                  : playing
                    ? '正在演奏'
                    : time >= song.duration
                      ? '演奏结束'
                      : time > 0
                        ? '已暂停'
                        : '准备演奏'}
              </span>
              <button
                aria-label="循环"
                aria-pressed={t.loop}
                title={t.loop ? '关闭循环' : '整曲循环'}
                onClick={() => {
                  t.setLoop(!t.loop)
                  notify(t.loop ? '已开启整曲循环' : '已关闭循环')
                }}
              >
                <Repeat />
              </button>
              <button
                className="abButton"
                aria-label="分段循环"
                aria-pressed={!!section}
                title="分段循环"
                disabled={!!song.readOnly}
                onClick={() => open('practice')}
              >
                {section ? barAt(song, section.a) + 1 + '–' + (barAt(song, section.b - 0.001) + 1) : 'A–B'}
              </button>
            </div>
            <div className="progress">
              <time>{fmt(time)}</time>
              <div>
                {section && (
                  <span
                    style={{
                      left: (section.a / song.duration) * 100 + '%',
                      width: ((section.b - section.a) / song.duration) * 100 + '%',
                    }}
                  />
                )}
                <input
                  type="range"
                  min="0"
                  step="any"
                  max={song.duration}
                  value={time}
                  aria-label="播放进度"
                  aria-valuetext={fmt(time)}
                  style={pct(time / song.duration)}
                  onChange={(ev) => {
                    scrub.current = scrub.current || t.running
                    t.seek(+ev.target.value, false)
                  }}
                  onBlur={resume}
                  onPointerUp={resume}
                  onPointerCancel={resume}
                  onKeyUp={resume}
                  onClick={resume}
                />
              </div>
              <time>{fmt(song.duration)}</time>
            </div>
            <div className="adjust">
              <Speed value={t.speed} change={setSpeed} />
              {piano.midi.output ? (
                <button onClick={() => open('settings')}>外接输出</button>
              ) : (
                <>
                  <button
                    aria-label={volume ? '静音' : '恢复音量'}
                    onClick={() => changeVolume(volume ? 0 : lastVolume.current)}
                  >
                    {volume ? <Volume2 /> : <VolumeX />}
                  </button>
                  <input
                    type="range"
                    aria-label="音量"
                    value={Math.round(volume * 100)}
                    step={1}
                    min="0"
                    max="100"
                    style={pct(volume)}
                    onChange={(ev) => changeVolume(+ev.target.value / 100)}
                  />
                </>
              )}
            </div>
          </div>
        </section>
        {keyboard}
        <footer>
          <span className="desktop">
            {hotkeys ? 'A S D F G H J K 试弹' : '字母键位已关闭'}　·　按住 Shift 延音　·　点击
            {roll ? '瀑布' : '谱面'}定位
          </span>
          <span className="mobile">轻触琴键试弹 · 点击{roll ? '瀑布' : '谱面'}定位</span>
          <button onClick={() => open('settings')}>
            <ScanLine />
            {piano.midi.output ? 'MIDI 输出' : quality + ' 层采样'}
          </button>
          <button onClick={() => open('about')}>音源与谱本</button>
        </footer>
      </main>
      <input
        hidden
        type="file"
        multiple
        ref={file}
        accept=".midi,.mid,.musicxml,.xml,.mxl,.pdf,.png,.jpg,.jpeg,.webp,.xjp"
        onChange={(ev) => {
          importMany(ev.target.files)
          ev.target.value = ''
        }}
      />
      {panel && (
        <Modal
          key={panel === 'reader' ? panel + (doc?.name || '') : panel}
          title={panel === 'reader' && doc ? doc.name : titles[panel]}
          close={close}
          wide={panel === 'reader' || panel === 'shelf'}
        >
          {panel === 'shelf' && (
            <Library
              current={song}
              fav={fav}
              favorite={favorite}
              choose={choose}
              files={files}
              pick={pickLocal}
              remove={removeLocal}
              storage={storage}
              onExport={exportLocal}
              localTab={localTab}
              linkScore={upload}
              upload={upload}
            />
          )}
          {panel === 'shelf' && toast && <p className="readerMsg">{toast}</p>}
          {panel === 'practice' && <Practice t={t} close={close} />}
          {panel === 'mixer' && (
            <>
              <Mixer
                t={t}
                done={() => {
                  saveMix()
                  close()
                }}
              />
              {toast && (
                <p role="status" className="readerMsg">
                  {toast}
                </p>
              )}
            </>
          )}
          {panel === 'settings' && (
            <Settings
              t={t}
              update={redraw}
              follow={follow}
              setFollow={setFollow}
              remember={remember}
              save={save}
              clear={reset}
            />
          )}
          {panel === 'about' && <About song={song} />}
          {panel === 'reader' && doc && (
            <Reader item={doc} autoPage={doc.pdf ? autoPage : undefined}>
              {!doc.file && !song.readOnly && (
                <div className="readPlayer">
                  <button aria-label="从头演奏" onClick={() => t.seek(t.region.a)}>
                    <SkipBack />
                  </button>
                  <button
                    className="miniPlay"
                    aria-label={t.running ? '暂停原谱演奏' : '播放原谱演奏'}
                    onClick={run}
                  >
                    {t.status === 'loading' ? (
                      <LoaderCircle className="spin" />
                    ) : playing ? (
                      <Pause fill="currentColor" />
                    ) : (
                      <Play fill="currentColor" />
                    )}
                  </button>
                  <time>{fmt(time)}</time>
                  <input
                    aria-label="原谱播放位置"
                    type="range"
                    min="0"
                    step="any"
                    max={song.duration}
                    value={time}
                    style={pct(time / song.duration)}
                    onChange={(ev) => {
                      scrub.current = scrub.current || t.running
                      t.seek(+ev.target.value, false)
                    }}
                    onBlur={resume}
                    onPointerUp={resume}
                    onPointerCancel={resume}
                    onKeyUp={resume}
                    onClick={resume}
                  />
                  <time>{fmt(song.duration)}</time>
                  <span>
                    第 {bar + 1} 小节
                    {meter.printed !== undefined ? ' · 原谱 ' + (meter.printed || '弱起') : ' · 手动翻页'}
                  </span>
                </div>
              )}
              {toast && (
                <div role="status" className="readerMsg">
                  {toast}
                </div>
              )}
            </Reader>
          )}
          {panel === 'import' && (
            <div className="content">
              <button className="fileSelect" onClick={upload}>
                <FileMusic />
                选择文件或拖入此处 · 支持批量导入
              </button>
              <h3>自动保存到本地</h3>
              <p>
                导入后可在同一浏览器的「曲谱库 → 本地」再次打开。选择 .xjp
                文件可合并恢复备份。隐私模式或清除浏览数据可能丢失曲谱。
              </p>
              <button
                className="outline"
                onClick={() => {
                  setLocalTab(true)
                  show('shelf')
                }}
              >
                本地曲库 · {files.length}
              </button>
              <h3>演奏与阅谱</h3>
              <p>
                MIDI 0 / 1 型（PPQ，2 MB 内）支持选轨与练习谱。MusicXML 与 MXL（5 MB
                内）可显示原谱，钢琴独奏常用记法支持演奏。复杂跳转仅供阅谱。
              </p>
              <h3>仅阅谱</h3>
              <p>PDF、PNG、JPEG、WebP，最多 25 MB。导入的文件只在本机处理，不上传。</p>
            </div>
          )}
        </Modal>
      )}
      {drag && <div className="drop">松开以载入本地乐谱</div>}
      {(toast || working) && !panel && (
        <div className="toast" role="status">
          {working || toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if (!portable && import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register('./sw.js').catch(() => {})
