import { defineConfig, devices } from '@playwright/test'
import { API_URL, WEB_URL } from './e2e/support/env.ts'

/**
 * Cần `docker compose up -d` và binary API đã build. Playwright tự tạo database `matching_qa`,
 * bật API và Vite riêng ở cổng 18080/15173, không chạm dữ liệu hay tiến trình dev.
 */
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000, // Lần mở trang đầu Vite còn phải biên dịch.
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: WEB_URL, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/support/start-api.ts',
      url: `${API_URL}/api/health`,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
      stdout: 'pipe',
    },
    { command: 'npx vite --config e2e/support/vite.config.ts', url: WEB_URL },
  ],
})
