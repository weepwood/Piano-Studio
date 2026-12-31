import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
function list(dir = '') {
  return readdirSync(join('dist', dir), { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? list(dir + f.name + '/') : [dir + f.name],
  )
}
const read = (f) => readFileSync(join('dist', f))
const files = list()
  .filter((f) => !f.startsWith('.') && f !== 'sw.js')
  .sort()
const hash = createHash('sha256')
for (const f of files) hash.update(f).update(read(f))
const version = hash.digest('hex').slice(0, 18)
writeFileSync(
  'dist/sw.js',
  readFileSync('scripts/sw.template.js', 'utf8')
    .replace('__VERSION__', JSON.stringify(version))
    .replace('__FILES__', JSON.stringify(files)),
)
const assets = Object.fromEntries(
  files
    // Only the single-file edition omits the separate story page.
    .filter((f) => f !== 'index.html' && f !== 'creative/sixth-raindrop.html' && !f.startsWith('assets/'))
    .map((f) => [f, read(f).toString('base64')]),
)
const html = read('index.html')
  .toString()
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)">/, (_, f) => '<style>' + read(f) + '</style>')
  .replace(
    /<script type="module"[^>]*src="([^"]+)"><\/script>/,
    (_, f) =>
      '<script>window.__PIANO_FILES__=' +
      JSON.stringify(assets) +
      '</script><script type="module">' +
      read(f)
        .toString()
        .replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
if (
  !html.includes('__PIANO_FILES__=') ||
  html.includes('href="./assets/') ||
  html.includes('src="./assets/') ||
  files.filter((f) => f.startsWith('assets/')).length !== 2
)
  throw Error('请检查独立版资源')
mkdirSync('release', { recursive: true })
writeFileSync('release/弦间钢琴.html', html)
console.log(
  '发布版本 ' +
    version +
    ' · ' +
    files.length +
    ' 项离线文件 · 独立版 ' +
    (Buffer.byteLength(html) / 1048576).toFixed(1) +
    ' MiB',
)
