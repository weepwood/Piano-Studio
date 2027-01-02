// node --import tsx tests/library-search.mjs
// Same query workload and 5 warmups + 31 samples as the search row in performance-profile.mjs.
import assert from 'node:assert/strict'
import { library } from '../src/library/index.ts'
import { prepareSearchIndex, searchEditions, searchTerms } from '../src/library/search.ts'
import { queries, searchBefore } from './search-reference.ts'

const start = performance.now()
const all = searchEditions([])
const open = performance.now() - start
const buildStart = performance.now()
const { singles, pairs } = prepareSearchIndex()
const build = performance.now() - buildStart
assert.deepEqual(all, library)
console.log('Empty query before indexing:', open.toFixed(3), 'ms for', all.length, 'editions')
console.log(
  'One-time index build:',
  build.toFixed(3),
  'ms for',
  singles.size,
  'singles and',
  pairs.size,
  'pairs',
)

const after = (query) => searchEditions(searchTerms(query.trim()))
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1]
const ids = (rows) => rows.map((e) => e.id)
const cases = queries.map(([query, count]) => ({ query, count, old: [], indexed: [] }))
for (let round = 0; round < 36; round++) {
  for (const [i, entry] of cases.entries()) {
    const { query, count } = entry
    const methods = (round + i) % 2 ? [searchBefore, after] : [after, searchBefore]
    let original, indexed
    for (const search of methods) {
      const start = performance.now()
      const hits = search(query)
      const ms = performance.now() - start
      if (search === searchBefore) {
        original = hits
        if (round >= 5) entry.old.push(ms)
      } else {
        indexed = hits
        if (round >= 5) entry.indexed.push(ms)
      }
    }
    assert.equal(original.length, count, query)
    assert.deepEqual(ids(indexed), ids(original), query)
  }
}

console.log('Query | Count | Before ms | Indexed ms | Speedup')
let totalBefore = 0,
  totalAfter = 0
function row(query, count, before, after) {
  console.log(
    [query, count, before.toFixed(6), after.toFixed(6), (before / after).toFixed(1) + '×'].join(' | '),
  )
}
for (const { query, count, old, indexed } of cases) {
  const a = median(old),
    b = median(indexed)
  row(query, count, a, b)
  totalBefore += a
  totalAfter += b
}
row('Mean of medians', '–', totalBefore / cases.length, totalAfter / cases.length)
console.log('Ordered result IDs verified in all', 36 * cases.length, 'comparisons')
