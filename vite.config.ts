import mdx from '@mdx-js/rollup'
import react from '@vitejs/plugin-react'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { topicsPlugin } from './topics-plugin.ts'

export default defineConfig({
  // 相對路徑：放在子網域或子路徑都能用
  base: './',
  plugins: [
    topicsPlugin(),
    { enforce: 'pre', ...mdx({ remarkPlugins: [remarkFrontmatter, remarkGfm], providerImportSource: '@mdx-js/react' }) },
    react(),
    VitePWA({
      registerType: 'prompt',
      manifestFilename: 'manifest.json',
      manifest: {
        name: '日文百科', short_name: '日文百科', lang: 'zh-Hant-TW', display: 'standalone',
        start_url: './', scope: './', background_color: '#f4f8f6', theme_color: '#f4f8f6',
        icons: [192, 512].map((n) => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' as const })),
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png}'],
        // 日文字型分成很多小檔，用到才下載並保留
        runtimeCaching: [{
          urlPattern: /\/assets\/.*\.woff2$/, handler: 'CacheFirst',
          options: { cacheName: 'fonts', expiration: { maxEntries: 400 } },
        }],
      },
    }),
  ],
  build: { target: 'es2023', chunkSizeWarningLimit: 700 },
  test: { include: ['tests/**/*.test.ts'] },
})
