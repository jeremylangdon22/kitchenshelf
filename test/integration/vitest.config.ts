import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

export default defineConfig({
  resolve: {
    alias: {
      // Point workspace packages with a dist/ at their TypeScript source so
      // integration tests never run against a stale compiled build.
      '@gourmise/db': resolve(__dirname, '../../lib/db/src/index.ts'),
      '@gourmise/ingest': resolve(__dirname, '../../lib/ingest/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
  },
})
