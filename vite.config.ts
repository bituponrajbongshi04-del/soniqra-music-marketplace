import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // GitHub Pages serves this repository under /soniqra-music-marketplace/.
  // Keep local development at the normal root path.
  base: process.env.GITHUB_ACTIONS ? '/soniqra-music-marketplace/' : '/',
  plugins: [react()],
})
