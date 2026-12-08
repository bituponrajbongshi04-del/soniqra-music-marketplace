import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  // GitHub Pages publishes under the repository path. Cloudflare Pages and local
  // development serve from the domain root.
  base: mode === 'github-pages' ? '/soniqra-music-marketplace/' : '/',
  plugins: [react()],
}))
