import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// 그림이 바뀌면 저장소 이름도 바뀌어서 새 그림을 다시 받아요
const hash = createHash('sha256')
for (const f of readdirSync('public/assets/q').sort()) hash.update(f).update(readFileSync(`public/assets/q/${f}`))
const IMG_CACHE = `q-img-${hash.digest('hex').slice(0, 10)}`

export default defineConfig({
  define: { __IMG_CACHE__: JSON.stringify(IMG_CACHE) },
  base: './', // GitHub Pages 하위 경로에서도 그대로 동작
  build: {
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules\/(react|react-dom|scheduler)\//, priority: 30 },
            { name: 'vendor-three', test: /node_modules\/three\//, priority: 25 },
            { name: 'vendor-charts', test: /node_modules\/(recharts|d3-|victory-vendor)\//, priority: 20 },
            { name: 'vendor-data', test: /node_modules\/(dexie|lucide-react)\//, priority: 15 },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],
      workbox: {
        // 앱과 문제 데이터는 여기서, 문항 그림은 src/lib/offline.ts에서 저장해요
        globPatterns: ['**/*.{js,css,html,json,png,svg}'],
        runtimeCaching: [{ urlPattern: /\/assets\/q\/[^/]+\.webp$/, handler: 'CacheFirst', options: { cacheName: IMG_CACHE } }],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      manifest: {
        name: '면허 한 번에', short_name: '면허 한 번에', lang: 'ko',
        description: '학과·기능·도로주행을 한곳에서 준비하는 1종 보통 면허 학습 앱',
        start_url: './', scope: './', display: 'standalone', orientation: 'any',
        background_color: '#262c33', theme_color: '#262c33',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
})
