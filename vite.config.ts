import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import staticPages from './vite/staticPages'

export default defineConfig({
  plugins: [react(), staticPages()],
  server: {
    port: 4321,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-motion': ['framer-motion'],
        },
      },
    },
  },
})
