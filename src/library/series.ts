import { library, type Edition } from './index'
import originals from './originals.json'
import recent from './recent.json'
import sonatas from './sonatas.json'
export const sectionsFor = (id?: string) =>
  id && Object.hasOwn(originals, id) ? originals[id as keyof typeof originals] : undefined
export const originalTune = (e: Edition) => Boolean(sectionsFor(e.id))
const lookup = new Map(library.map((e) => [e.id, e]))
const sequence = (ids: string[]) => ids.map((id) => lookup.get(id)!)
export const beethoven = Object.values(sonatas).map(sequence)
export const originalsByAlbum = ['晴雨之间', '沿途有光'].map((album) =>
  library.filter((e) => originalTune(e) && e.opus.startsWith(album + ' ')),
)
export const cycles = [
  ...originalsByAlbum,
  ...beethoven,
  sequence(['k331-1', '613', 'turkish']),
  sequence(['185', '186', '187']),
  sequence(['210', '211', '212']),
  sequence(['232', '233', '234']),
  sequence(['356', '357', '358']),
]
export const groupFor = (id?: string) => (id ? cycles.find((xs) => xs.some((e) => e.id === id)) : undefined)
const numbers = new Map<string, number>()
beethoven.forEach((xs, i) => xs.forEach((x) => numbers.set(x.id, i + 1)))
// The title refers to the original composition. The catalogue contains
// historical editions, not arrangements taken from anime soundtracks.
const related: Record<string, string> = {
  amazing: '名侦探柯南 · 战栗的乐谱',
  gymno: '凉宫春日的消失',
  tom: '猫和老鼠 · 猫的协奏曲',
  ode: '新世纪福音战士',
  air: '新世纪福音战士',
  sugar: '幻想曲 · 胡桃夹子组曲',
  trepak: '幻想曲 · 胡桃夹子组曲',
  'b14-3': '四月是你的谎言 · 钢琴之森',
  '743': '四月是你的谎言',
  '1778': '四月是你的谎言',
  '1693': '四月是你的谎言 · 关联曲集',
  '937': '四月是你的谎言 · 关联曲集',
  turkish: '四月是你的谎言 · 关联曲集',
  'little-star': '四月是你的谎言 · 变奏曲原主题',
  '931': '钢琴之森',
  '914': '钢琴之森',
}
export const animeFor = (e: Edition) => related[e.id] || ''
export const chineseTune = (e: Edition) => e.style.startsWith('华语')
export const newTune = (e: Edition) => Object.hasOwn(recent, e.id)
// Curated suggestions for short videos. These aren't chart positions.
const backingTracks = new Set([
  'gymno',
  'tom',
  'habanera',
  'can',
  '263',
  'daisy',
  'sugar',
  'trepak',
  'hungary',
  'danube',
  'air',
  'greens',
  'ode',
  'sakura',
  'canon',
  'moon',
  'turkish',
  'b14-3',
  '931',
  '846',
  'little-star',
  'cn0',
  'farewell',
  'jingle',
])
export const soundtrack = (e: Edition) => backingTracks.has(e.id)
export const popular = (e: Edition) =>
  originalTune(e) ||
  e.style === '流行金曲' ||
  soundtrack(e) ||
  ['amazing', 'goinghome', 'swanee'].includes(e.id) ||
  [
    'canon',
    'cn0',
    'farewell',
    'friends',
    'silent',
    'little-star',
    'jingle',
    'birthday',
    'brahms',
    '1693',
    '931',
    'moon',
    'b14-3',
    'turkish',
    '1778',
    '1777',
    '263',
    '23',
    '504',
    '1888',
    '846',
    '743',
    '295',
    '926',
  ].includes(e.id)
// Keep the same normalization for built-in, local and external search.
export const normalizeSearch = (s: string) =>
  s
    .replace(/柴科夫斯基/g, '柴可夫斯基')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s.,·]/g, '')

// Published editions are immutable. A different edition with the same ID can
// carry different metadata, so cache by object identity.
const texts = new WeakMap<Edition, string>()
export function editionText(e: Edition) {
  let text = texts.get(e)
  if (text === undefined) {
    text = normalizeSearch([e.title, e.composer, e.name, e.writer, e.opus, e.style, keywords(e)].join(' '))
    texts.set(e, text)
  }
  return text
}

export function matchesEdition(e: Edition, terms: string[]) {
  const text = editionText(e)
  return terms.every((term) => text.includes(term))
}

export function keywords(e: Edition) {
  const alt: Record<string, string> = {
    '1590': '降E大调夜曲 第二夜曲 Nocturne in E-flat major',
    '471': '降D大调前奏曲 Raindrop',
    '1687': '升F小调玛祖卡 Mazurka',
    '1959': '第一号叙事曲 Ballade No. 1',
    '1647': '安慰曲 第三首 安慰曲第3首 Consolation',
    '1994': '阿拉伯风格曲第二首 Arabesque No. 2',
    '38': '第二号吉姆诺佩蒂 裸体舞曲第二号',
    '39': '第三号吉姆诺佩蒂 裸体舞曲第三号',
    '2035': '第一首玄秘曲 诺西安舞曲第一号',
    '1679': '威尼斯船歌 作品19之6',
    '1171': '柴科夫斯基 炉边 一月壁炉旁',
    '2080': '柴科夫斯基 古法兰西歌曲 古老的法兰西歌曲',
    '354': '童年情景 异国与异国人 异国和异国的人们',
    '1023': 'F小调音乐瞬间 音乐瞬间第三首',
    '898': '海湾的传说 旅行回忆',
    'sixth-raindrop': '钢琴手记 雨滴 开窗 叙事 故事 第四版',
    halfbeat: '甜歌 华语流行 轻快',
    headwind: '动漫音乐 动画 冒险 热血',
    snowfall: '浪漫抒情 华尔兹 圆舞曲 三拍子',
    osmanthus: '华语流行 国风 五声音阶',
    catwalk: '动漫音乐 动画 爵士 摇摆',
    unread: '华语流行 节奏布鲁斯 R&B 伤感',
    whale: '动漫音乐 动画 奇幻 治愈',
    windows: '浪漫抒情 电影感 钢琴独奏',
    farewell: '李叔同 长亭外 送别',
    cn0: '鲜花调 好一朵美丽的茉莉花',
    canon: '卡农 Canon in D',
    friends: '友谊天长地久',
    birthday: '祝你生日快乐 Happy Birthday',
    tigers: '两只老虎 兄弟雅各',
    'little-star': '一闪一闪亮晶晶',
  }
  return [
    classical(e),
    // Some source catalogues abbreviate Opus and number as “O 15 N 7”.
    e.opus.startsWith('O ') ? e.opus.replace(/^O /, 'Op. ').replace(/ N (\d+)/, ' No. $1') : '',
    e.source.includes('mutopiaproject.org') ? 'Mutopia ' + e.id : '',
    originalTune(e) ? '原创 流行曲 原创钢琴曲' : '',
    sectionsFor(e.id)?.some((s) => s.name.startsWith('副歌')) ? '副歌' : '',
    alt[e.id],
    recent[e.id as keyof typeof recent],
    animeFor(e),
    animeFor(e) ? '动漫音乐 动画 古典' : '',
    chineseTune(e) && !originalTune(e) ? '华语经典' : '',
    popular(e) && !originalTune(e) ? '流行曲 经典旋律' : '',
    soundtrack(e) ? '网红曲 网络配乐 网络热门 短视频配乐 常用配乐 BGM' : '',
  ]
    .filter(Boolean)
    .join(' ')
}
function classical(e: Edition) {
  const n = numbers.get(e.id)
  return n
    ? '第' + n + '号奏鸣曲 钢琴奏鸣曲第' + n + '号 Beethoven ' + (n === 14 ? '月光 Moonlight 升C小调' : '')
    : e.id === 'turkish'
      ? 'K.331 第三乐章 土耳其进行曲'
      : ''
}
// First numbered measure on each page of the 1915 Durand printing.
const pages: Record<string, number[]> = {
  moon: [1, 21, 45],
  'b14-2': [0],
  'b14-3': [1, 20, 38, 60, 78, 103, 122, 144, 164, 182],
}
export function pageFor(id?: string, printed?: number) {
  if (sectionsFor(id) && printed) return 1 + Math.floor((printed - 1) / 16)
  if (!id || !pages[id] || printed === undefined) return
  return Math.max(1, pages[id].filter((m) => m <= printed).length)
}
