import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Everything is bundled and served from the site itself: no CDN, no runtime external calls.
export default defineConfig({ base: './', plugins: [react(), tailwindcss()] })
