import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const jalur = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  resolve: {
    alias: { '@shared': jalur('./src/shared') }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    restoreMocks: true
  }
})
