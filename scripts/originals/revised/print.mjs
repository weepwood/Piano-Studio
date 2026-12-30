import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const b = await chromium.launch()
try {
  for (const id of [
    'letters',
    'soda',
    'tidal',
    'halfbeat',
    'headwind',
    'snowfall',
    'osmanthus',
    'catwalk',
    'unread',
    'whale',
    'windows',
  ]) {
    const page = await b.newPage({ viewport: { width: 794, height: 1123 } })
    await page.goto(pathToFileURL(resolve(id + '.html')).href)
    await page.evaluate(() => document.fonts.ready)
    console.log(
      id,
      await page.evaluate(() =>
        [...document.querySelectorAll('article')].map((x) => [
          x.offsetHeight,
          x.scrollHeight,
          x.querySelectorAll('.system').length,
        ]),
      ),
    )
    await page.screenshot({ path: id + '.png' })
    await page.pdf({ path: id + '.pdf', printBackground: true, preferCSSPageSize: true })
    await page.close()
  }
} finally {
  await b.close()
}
