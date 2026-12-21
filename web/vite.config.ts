import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In production Phoenix serves this build, so the app always calls its own
// origin. In development Vite forwards those same paths to `mix phx.server`.
const devBackendUrl = 'http://localhost:4000'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: devBackendUrl,
        changeOrigin: true,
        timeout: 600000,
      },
      '/socket': {
        target: devBackendUrl,
        ws: true,
      },
    },
  },
})
