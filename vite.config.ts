import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './', // GitHub Pages 하위 경로에서도 그대로 동작
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],
      workbox: {
        // 문항 그림까지 모두 저장해서 인터넷 없이도 전부 풀 수 있게 해요
        globPatterns: ['**/*.{js,css,html,json,webp,png,svg}'],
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
