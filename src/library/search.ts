import { library, type Edition } from './index'
import type { LocalEntry } from './local'
import { editionText, matchesEdition, normalizeSearch } from './series'

export function searchTerms(query: string) {
  return query ? query.split(/\s+/).map(normalizeSearch).filter(Boolean) : []
}

// String.includes compares UTF-16 code units. Pack two of them without
// allocating a substring for every adjacent pair in the catalogue.
const pairAt = (text: string, i: number) => (text.charCodeAt(i - 1) << 16) | text.charCodeAt(i)

// Each posting contains an edition at most once, in catalogue order.
function append(postings: Map<number, Edition[]>, key: number, e: Edition) {
  const entries = postings.get(key)
  if (!entries) postings.set(key, [e])
  else if (entries[entries.length - 1] !== e) entries.push(e)
}

type Postings = ReadonlyMap<number, readonly Edition[]>
type SearchIndex = { readonly singles: Postings; readonly pairs: Postings }
let index: SearchIndex | undefined
export function prepareSearchIndex() {
  if (index) return index
  const singles = new Map<number, Edition[]>()
  const pairs = new Map<number, Edition[]>()
  for (const e of library) {
    const text = editionText(e)
    for (let i = 0; i < text.length; i++) {
      append(singles, text.charCodeAt(i), e)
      if (i) append(pairs, pairAt(text, i), e)
    }
  }
  index = { singles, pairs }
  return index
}

function shortestPosting(term: string, { singles, pairs }: SearchIndex) {
  if (term.length === 1) return singles.get(term.charCodeAt(0))
  let shortest: readonly Edition[] = library
  for (let i = 1; i < term.length; i++) {
    const entries = pairs.get(pairAt(term, i))
    if (!entries) return
    if (entries.length < shortest.length) shortest = entries
  }
  return shortest
}

type Filters = {
  selection?: readonly Edition[]
  style?: string
  composer?: string
  level?: number
  collection?: (e: Edition) => boolean
  favorites?: ReadonlySet<string>
}

export function searchEditions(terms: string[], filters: Filters = {}) {
  const { selection = library, style, composer, level, collection, favorites } = filters
  let candidates: readonly Edition[] = selection
  let exact = !terms.length
  // A substring match must contain every adjacent pair. Start with the
  // shortest posting, then verify full terms. Sonata selections keep their
  // own order by testing their precomputed texts directly.
  if (terms.length && selection === library) {
    const postings = prepareSearchIndex()
    for (const term of terms) {
      const entries = shortestPosting(term, postings)
      if (!entries) return []
      if (entries.length < candidates.length) candidates = entries
    }
    // A single one- or two-unit term is already matched in full.
    exact = terms.length === 1 && terms[0].length <= 2
  }
  return candidates.filter(
    (e) =>
      (exact || matchesEdition(e, terms)) &&
      (!style || e.style === style) &&
      (!composer || e.composer === composer) &&
      (!collection || collection(e)) &&
      (!level || level === e.level) &&
      (!favorites || favorites.has(e.id)),
  )
}

// Local import, replacement and deletion change the current files list.
// Keep only normalized text for live objects, never a cached list of hits.
function matcher<T extends object>(fields: (entry: T) => string) {
  const texts = new WeakMap<T, string>()
  return (entry: T, terms: string[]) => {
    if (!terms.length) return true
    let text = texts.get(entry)
    if (text === undefined) {
      text = normalizeSearch(fields(entry))
      texts.set(entry, text)
    }
    return terms.every((term) => text.includes(term))
  }
}

export const matchesRow = matcher((row: string[]) => row.join(' '))
const matchesLocal = matcher((s: LocalEntry) => [s.title, s.name, s.composer, s.category].join(' '))
export function searchLocal(files: LocalEntry[], terms: string[], filter: string) {
  return files.filter(
    (s) => matchesLocal(s, terms) && (!filter || (filter === 'play' ? s.mode === 'play' : s.mode !== 'play')),
  )
}
