import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwind()],
  build: { outDir: 'dist/web', emptyOutDir: true },
  server: { proxy: { '/api': `http://127.0.0.1:${process.env.PORT ?? loadEnv(mode, process.cwd(), 'PORT').PORT ?? 3000}` } },
}))
