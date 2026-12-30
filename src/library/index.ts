import editions from './editions.json'
import stats from './stats.json'
import { midi } from '../music/midi'
import { prelude } from '../music/prelude'
import type { Song } from '../music/model'
import { bytes } from '../assets'
const statsById = new Map(stats.map((s) => [s.id, s]))
export const library = editions.map((e) => {
  const detail = statsById.get(e.id)
  if (!detail) throw Error('缺少曲谱统计，请先执行 npm run catalog')
  return { ...e, ...detail }
})
export type Edition = (typeof library)[number]
export async function readEdition(e: Edition): Promise<Song> {
  if (e.id === '846') return prelude()
  const data = await bytes('scores/' + e.id + '.mid')
  const song = midi(data, e.title, {
    hands: e.hands.split('').map((k) => (k === 'r' ? 'right' : 'left')),
    pickup: e.pickup,
  })
  if (e.rights === 'Original') {
    song.bars.forEach((bar, i) => (bar.printed = i + 1))
  }
  song.id = e.id
  song.composer = e.composer
  return song
}
