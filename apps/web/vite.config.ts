import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(() => {
  const target = process.env.RIPEYE_API_ORIGIN || 'http://127.0.0.1:8001'
  const proxy = { '/demo/api': { target, changeOrigin: true } }
  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
    build: {
      outDir: '../../dist',
      emptyOutDir: true,
    },
  }
})
