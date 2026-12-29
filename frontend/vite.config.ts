import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Read VITE_* variables from the single .env at the repo root.
  envDir: '..',
  server: { port: 5173 },
  // Unit tests live next to the code; the Playwright tests in e2e/ run separately.
  test: { include: ['src/**/*.test.ts'] },
})
