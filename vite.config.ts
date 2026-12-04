import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  // GitHub Pages serves this repository under /soniqra-music-marketplace/.
  // Local development keeps the normal root path.
  base: mode === 'production' ? '/soniqra-music-marketplace/' : '/',
  plugins: [react()],
}))
