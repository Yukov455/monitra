import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
    ...(mode === 'demo'
      ? {}
      : {
          proxy: {
            '/api': { target: 'http://localhost:8000', changeOrigin: true },
            '/auth': { target: 'http://localhost:8080', changeOrigin: true },
          },
        }),
  },
}))
