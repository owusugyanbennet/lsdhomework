import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { nitro } from 'nitro/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ...(process.env.VERCEL ? [nitro()] : [])],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3001',
    },
  },
})
