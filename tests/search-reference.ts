// Reference path from 63ae1ea. Keep it independent of the index and its query parser.
import { library, type Edition } from '../src/library'
import { keywords } from '../src/library/series'

export const queries = [
  ['肖邦', 17],
  ['肖', 17],
  ['e', 378],
  ['月光', 5],
  ['Moonlight', 3],
  ['Gymnopédie', 3],
  ['降E大调夜曲', 1],
  ['柴科夫斯基', 6],
  ['opus', 5],
  ['Op.15 No.7', 1],
  ['ChOpIn 夜曲', 1],
  ['曲库无匹配234567', 0],
] as const

export const normalizeBefore = (s: string) =>
  s
    .replace(/柴科夫斯基/g, '柴可夫斯基')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s.,·]/g, '')

export function textBefore(e: Edition) {
  return normalizeBefore([e.title, e.composer, e.name, e.writer, e.opus, e.style, keywords(e)].join(' '))
}

export function searchBefore(query: string, selection = library) {
  const terms = query.trim().split(/\s+/).map(normalizeBefore)
  return selection.filter((e) => {
    const text = textBefore(e)
    return terms.every((term) => text.includes(term))
  })
}
