import { readdirSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

const ART_DIRS = ['cards', 'art']

/** Lists the artwork files that really exist under public/, so the UI never requests a missing image. */
function listArt(): string[] {
  return ART_DIRS.flatMap((dir) => {
    try {
      return readdirSync(path.resolve(__dirname, 'public', dir))
        .filter((f) => /\.(png|jpe?g|webp|avif|svg)$/i.test(f))
        .map((f) => `/${dir}/${f}`)
    } catch {
      return []
    }
  })
}

function artManifest(): Plugin {
  return {
    name: 'art-manifest',
    configureServer(server) {
      server.middlewares.use('/art-manifest.json', (_req, res) => {
        res.setHeader('content-type', 'application/json')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify(listArt()))
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'art-manifest.json', source: JSON.stringify(listArt()) })
    },
  }
}

export default defineConfig({
  plugins: [react(), nodePolyfills(), artManifest()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      '@tanstack/react-query',
      'wagmi',
      'wagmi/chains',
      'wagmi/connectors',
      'viem',
      'viem/chains',
      'connectkit',
      'framer-motion',
      'lucide-react',
      'sonner',
      'clsx',
      'tailwind-merge',
      'vite-plugin-node-polyfills/shims/buffer',
      'vite-plugin-node-polyfills/shims/global',
      'vite-plugin-node-polyfills/shims/process',
    ],
  },
  server: {
    allowedHosts: true,
    cors: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
})
