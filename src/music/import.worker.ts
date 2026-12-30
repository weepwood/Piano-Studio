import { midi } from './midi'
import { musicXml, openMxl } from './xml'
self.onmessage = ({ data }: { data: { bytes: Uint8Array; name: string } }) => {
  try {
    const { bytes, name } = data
    const title = name.replace(/\.[^./]+$/, '')
    const song = /\.midi?$/i.test(name)
      ? midi(bytes, title)
      : musicXml(
          /\.mxl$/i.test(name) ? openMxl(bytes) : new TextDecoder('utf-8', { fatal: true }).decode(bytes),
          title,
        )
    self.postMessage({ song })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : '无法读取乐谱' })
  }
}
