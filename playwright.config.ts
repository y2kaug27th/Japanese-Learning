import { defineConfig } from '@playwright/test'
// 預設測試本機建置結果；設定 BASE_URL 可改測容器
const url = process.env.BASE_URL ?? 'http://localhost:4173'
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 30_000,
  use: { baseURL: url, channel: 'msedge', locale: 'zh-TW', serviceWorkers: 'block' },
  webServer: process.env.BASE_URL ? undefined : { command: 'npm run preview', url, reuseExistingServer: true },
})
