import assert from 'node:assert/strict'
import { test } from 'node:test'
import { library, type Edition } from '../src/library'
import external from '../src/library/external.json'
import type { LocalEntry } from '../src/library/local'
import {
  matchesRow,
  prepareSearchIndex,
  searchEditions,
  searchLocal,
  searchTerms,
} from '../src/library/search'
import { beethoven, matchesEdition, originalTune, popular, soundtrack } from '../src/library/series'
import wish from '../src/library/wishlist.json'
import { normalizeBefore, queries, searchBefore, textBefore } from './search-reference'

function sameOrder(actual: Edition[], expected: Edition[], query: string) {
  assert.deepEqual(
    actual.map((e) => e.id),
    expected.map((e) => e.id),
    query,
  )
  assert.ok(
    actual.every((e, i) => e === expected[i]),
    query,
  )
}

test('400 首曲库先展示空查询，首次输入和空闲预建共用索引，逐查询核对结果及顺序', () => {
  sameOrder(searchEditions([]), library, 'empty')
  for (const [query, count] of queries) {
    const expected = searchBefore(query)
    assert.equal(expected.length, count, query)
    sameOrder(searchEditions(searchTerms(query)), expected, query)
  }
  assert.equal(prepareSearchIndex(), prepareSearchIndex())
  for (const query of [
    '',
    '   ',
    ' . , · ',
    'e',
    '琴',
    'Op',
    'Op. 27 No. 2',
    'K.331',
    '第14号奏鸣曲',
    '  柴可夫斯基  ',
    'BÜRGMÜLLER',
    'GyMnOpE\u0301Die',
    '肖邦 肖邦',
    '  夜曲\tChopin  ',
    'Xiao Bang',
    '四月是你的谎言',
    '短视频配乐',
    '原创 副歌',
    '钢琴手记',
    'Mutopia 471',
    '🎹',
  ])
    sameOrder(searchEditions(searchTerms(query)), searchBefore(query), query)

  const variant = { ...library[0], title: '同一编号的新版本' }
  assert.equal(matchesEdition(library[0], searchTerms(variant.title)), false)
  assert.equal(matchesEdition(variant, searchTerms(variant.title)), true)
})

test('全库单字、相邻字符、标题、英文名、作曲家、作品号与跨字段子串均保留原有搜索语义', () => {
  const texts = library.map(textBefore)
  const probes = new Set<string>()
  for (const text of texts) {
    for (let i = 0; i < text.length; i++) {
      probes.add(text[i])
      probes.add(text.slice(i, i + 2))
    }
  }
  for (const e of library) {
    probes.add(e.title)
    probes.add(e.name)
    probes.add(e.composer + ' ' + e.opus)
    probes.add(e.title.slice(-2) + e.composer.slice(0, 2))
  }
  for (const query of probes) {
    const terms = query.trim().split(/\s+/).map(normalizeBefore)
    const expected = library.filter((_, i) => terms.every((term) => texts[i].includes(term)))
    sameOrder(searchEditions(searchTerms(query)), expected, query)
  }
})

test('收藏变更、曲集、风格、作曲家、难度及 32 组奏鸣曲队列沿用原排序', () => {
  const favorites = new Set(
    library
      .filter((_, i) => i % 3 === 0)
      .reverse()
      .map((e) => e.id),
  )
  for (const selection of [library, beethoven.flat(), ...beethoven]) {
    for (const query of ['', 'Beethoven', '月光', '第14号奏鸣曲']) {
      const terms = searchTerms(query)
      const expected = searchBefore(query, selection)
      sameOrder(searchEditions(terms, { selection }), expected, query)
      sameOrder(
        searchEditions(terms, { selection, favorites }),
        expected.filter((e) => favorites.has(e.id)),
        query,
      )
    }
  }
  favorites.clear()
  assert.equal(searchEditions([], { favorites }).length, 0)
  favorites.add('moon')
  assert.deepEqual(
    searchEditions(searchTerms('月光'), { favorites }).map((e) => e.id),
    ['moon'],
  )
  for (const collection of [popular, originalTune, soundtrack]) {
    const { style, composer, level } = library.find(collection)!
    const expected = searchBefore(composer).filter(
      (e) => e.style === style && e.composer === composer && collection(e) && e.level === level,
    )
    sameOrder(
      searchEditions(searchTerms(composer), { collection, style, composer, level }),
      expected,
      composer,
    )
  }
})

test('本地导入、同 ID 替换、删除及演奏或阅谱筛选只取当前列表，外部和找谱多词结果一致', () => {
  const a: LocalEntry = {
    id: 'a',
    title: '演奏练习',
    name: 'Étude.mid',
    type: 'audio/midi',
    size: 1,
    modified: 1,
    created: 1,
    mode: 'play',
    tracks: 1,
    duration: 1,
    composer: '测试作曲家',
    category: '练习曲',
  }
  const b: LocalEntry = { ...a, id: 'b', name: '练习.pdf', title: '谱面练习', mode: 'document' }
  const c: LocalEntry = { ...a, name: '新谱.xml', title: '新谱', category: undefined, mode: 'score' }
  for (const files of [[], [a], [b, a], [c, b], [b], []]) {
    for (const query of ['', '练习', 'ETUDE 测试', '练习曲', '新谱', 'PDF']) {
      const terms = query.split(/\s+/).map(normalizeBefore)
      for (const filter of ['', 'play', 'read']) {
        const expected = files.filter(
          (s) =>
            terms.every((t) =>
              normalizeBefore([s.title, s.name, s.composer, s.category].join(' ')).includes(t),
            ) &&
            (!filter || (filter === 'play' ? s.mode === 'play' : s.mode !== 'play')),
        )
        assert.deepEqual(searchLocal(files, searchTerms(query), filter), expected, query + filter)
      }
    }
  }
  for (const rows of [external, wish]) {
    for (const query of ['', '动画', 'Bach', '月光', '琴', '未匹配90123', rows[0][0] + ' ' + rows[0][1]]) {
      const terms = query.split(/\s+/).map(normalizeBefore)
      const expected = rows.filter((row) => terms.every((t) => normalizeBefore(row.join(' ')).includes(t)))
      const indexed = searchTerms(query)
      assert.deepEqual(
        rows.filter((row) => matchesRow(row, indexed)),
        expected,
        query,
      )
    }
  }
})
