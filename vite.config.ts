import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// Serve the generator's self-contained document unchanged, including in development.
const creativePage = 'creative/sixth-raindrop.html'
const readCreative = () => readFileSync('docs/' + creativePage)

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'creative-page',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url?.split('?')[0] !== '/' + creativePage) return next()
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(readCreative())
        })
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: creativePage, source: readCreative() })
      },
    },
  ],
  worker: { format: 'iife' },
  build: {
    rolldownOptions: {
      onwarn(warning, warn) {
        // The entire app runs in the browser, with no React server component boundary.
        if (
          warning.code === 'MODULE_LEVEL_DIRECTIVE' &&
          warning.message.includes('use client') &&
          /node_modules\/(@base-ui|lucide-react)\//.test(warning.message)
        )
          return
        warn(warning)
      },
    },
    target: 'es2022',
    assetsInlineLimit: 310000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1200,
  },
})
