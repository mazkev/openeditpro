import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import edgeTTSHandler from './api/edge-tts.ts'

function edgeTTSPlugin(): Plugin {
  return {
    name: 'vite-plugin-edge-tts',
    configureServer(server) {
      server.middlewares.use('/api/edge-tts', edgeTTSHandler)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/edge-tts', edgeTTSHandler)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), edgeTTSPlugin()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-vendor', test: /node_modules[\\/]three/ },
            { name: 'mediabunny-vendor', test: /node_modules[\\/]mediabunny/ },
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|lucide-react)/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api/tts': {
        target: 'https://translate.google.com/translate_tts',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/tts/, ''),
        headers: {
          'Referer': 'https://translate.google.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      },
    },
  },
  preview: {
    proxy: {
      '/api/tts': {
        target: 'https://translate.google.com/translate_tts',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/tts/, ''),
        headers: {
          'Referer': 'https://translate.google.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      },
    },
  },
})
