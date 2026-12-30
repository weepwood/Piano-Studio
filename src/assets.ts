declare global {
  interface Window {
    __PIANO_FILES__?: Record<string, string>
  }
}
export const portable = typeof window !== 'undefined' && !!window.__PIANO_FILES__
export async function bytes(file: string) {
  const src = window.__PIANO_FILES__?.[file]
  if (src) {
    const bin = atob(src),
      a = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i)
    return a
  }
  if (portable) throw Error('离线包缺少 ' + file)
  const res = await fetch('./' + file)
  if (!res.ok) throw Error('资源加载失败，请检查网络后重试')
  return new Uint8Array(await res.arrayBuffer())
}
export async function jsFile(name: string) {
  if (!portable) return new URL('./vendor/' + name, location.href).href
  return URL.createObjectURL(new Blob([await bytes('vendor/' + name)], { type: 'text/javascript' }))
}
