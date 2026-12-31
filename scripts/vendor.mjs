import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
mkdirSync('public/vendor', { recursive: true })
for (const asset of ['pdf.min.mjs', 'pdf.worker.min.mjs'])
  copyFileSync('node_modules/pdfjs-dist/legacy/build/' + asset, 'public/vendor/' + asset)
copyFileSync(
  'node_modules/opensheetmusicdisplay/build/opensheetmusicdisplay.min.js',
  'public/vendor/osmd.js',
)
const codecs = ['jbig2', 'openjpeg', 'qcms_bg']
for (const name of codecs)
  copyFileSync('node_modules/pdfjs-dist/wasm/' + name + '.wasm', 'public/vendor/' + name + '.wasm')
const licenseFiles = [
  ...['JBIG2', 'OPENJPEG', 'PDFJS_JBIG2', 'PDFJS_OPENJPEG', 'PDFJS_QCMS', 'QCMS'].map(
    (n) => 'node_modules/pdfjs-dist/wasm/LICENSE_' + n,
  ),
  'credits/SAMPLES-LICENSE.txt',
  ...[
    'react',
    '@babel/runtime',
    '@base-ui/react',
    '@base-ui/utils',
    '@floating-ui/core',
    '@floating-ui/dom',
    '@floating-ui/react-dom',
    '@floating-ui/utils',
    'reselect',
    'use-sync-external-store',

    'react-dom',
    'scheduler',
    '@xmldom/xmldom',
    'fflate',
    'lucide-react',
    'pdfjs-dist',
    'opensheetmusicdisplay',
  ].map((key) => 'node_modules/' + key + '/LICENSE'),
  'node_modules/@vexflow-fonts/bravura/LICENSE.txt',
  'node_modules/opensheetmusicdisplay/build/opensheetmusicdisplay.min.js.LICENSE.txt',
]
const scores = JSON.parse(readFileSync('src/library/editions.json'))
const intro = `弦间 · Piano Studio
Salamander Grand Piano V3, Alexander Holm — CC BY 3.0
https://creativecommons.org/licenses/by/3.0/
https://archive.org/details/SalamanderGrandPianoV3
https://github.com/darosh/samples-piano
Source sets by Jan Forst, @audio-samples/piano-{velocity1 through velocity16,harmonics,release,pedals} 1.0.5.
Changes: a selection of samples was trimmed, faded and transcoded to MP3. Short fallback attacks were derived from layer 8. Playback adjusts pitch and gain. The MIT notice below applies to the packaging. The original sample license remains CC BY 3.0.

Original piano suites — 沿途有光 and 晴雨之间, eleven original compositions created with AI for this studio, including piano notation and performance data. See entries marked Original.

Historical scores and digital editions — see the rights of each entry below.
Mutopia Project: original MIDI and A4 PDF files in the new collection are redistributed unchanged. The listed CC BY and CC BY-SA terms apply to the individual digital editions. Retain the typesetter credits, copyright notices, source links and license links. Adaptations of ShareAlike material must follow the applicable license.

BWV 846, Prelude: entered from Kroll 1866, with playback dynamics and tempo. Mozart K.331 III entered from the 1878 Breitkopf edition with performance adjustments.
76 Beethoven movements: Paul Dukas, Durand 1915, plates 9327/9328. Printed facsimiles and pitch data transcribed by Craig Stuart Sapp via https://github.com/craigsapp/beethoven-piano-sonatas . New performance data with adjusted repeats, dynamics, tempi and articulation.
Mozart K.331 I and Clementi Op.36 no.1 combine successive parts, Joplin Magnetic Rag has an adjusted tempo. Other classical digital transcriptions via The Mutopia Project.
30 keyboard arrangements for edition 1.3. Historic public-domain themes with new piano accompaniment, dynamics and edits. Printed sources: John Barrow, Travels in China (1804), pp.316-322 via Project Gutenberg #28729. J. A. van Aalst, Chinese Music (1884), pp.38,42,44 via Cornell University. J. P. Ordway, Dreaming of Home and Mother (1868), Levy collection 100.068. The Golden Book of Favorite Songs (1923), Hall & McCreary, via Internet Archive. Canon theme excerpt from Staatsbibliothek zu Berlin Mus.ms. 16481/8, ca.1838-42.
36 keyboard arrangements for edition 1.4. New transcriptions and arrangements based on the 1920 Gongche anthology, 19th century scores, and further public-domain editions through 1925. The attached facsimile pages are extracts. Full edition references, scan numbers and links are listed below.
The search directory is metadata only. No commercial soundtrack recordings or scores are included.
https://www.mutopiaproject.org/legal.html
`
const details = scores.map((x) =>
  [
    x.id + ' — ' + x.writer + ' / ' + x.name,
    x.rights,
    x.edition,
    x.transcription,
    x.source,
    x.reference,
    ...(x.sources || []),
    x.mid,
    x.pdf,
  ]
    .filter(Boolean)
    .join('\n'),
)
writeFileSync(
  'public/NOTICE.txt',
  [intro, ...details, ...licenseFiles.map((f) => f + '\n\n' + readFileSync(f, 'utf8'))].join('\n\n'),
)
