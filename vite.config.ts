import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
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
