import Parser from './import.worker?worker&inline'
import type { Song } from './model'
export async function importFile(file: File): Promise<Song> {
  const limit = /\.midi?$/i.test(file.name) ? 2 : 5
  if (file.size > limit * 1024 * 1024) throw Error('该格式文件上限为 ' + limit + ' MB')
  if (!/\.(midi?|mxl|musicxml|xml)$/i.test(file.name)) throw Error('请选择 MIDI、MusicXML、MXL、PDF 或图片')
  const buffer = await file.arrayBuffer()
  return new Promise((resolve, reject) => {
    const worker = new Parser()
    const timer = setTimeout(() => finish('乐谱处理超时，请减少轨道或拆分文件'), 12000)
    function finish(error?: string, song?: Song) {
      clearTimeout(timer)
      worker.terminate()
      if (error || !song) reject(Error(error || '无法读取乐谱'))
      else resolve({ ...song, file: file.name })
    }
    worker.onmessage = ({ data }) => finish(data.error, data.song)
    worker.onerror = () => finish('乐谱解析失败，请检查文件格式')
    worker.postMessage({ name: file.name, bytes: new Uint8Array(buffer) }, [buffer])
  })
}
