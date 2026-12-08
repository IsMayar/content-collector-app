import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: '.artifacts/playwright/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5174',
    ...(process.env.PLAYWRIGHT_BROWSER === 'firefox'
      ? { browserName: 'firefox' as const }
      : process.env.PLAYWRIGHT_BROWSER === 'webkit'
        ? { browserName: 'webkit' as const }
        : { channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' }),
    trace: 'retain-on-failure',
  },
  webServer: {
    command:
      'npx vite --config vite.browser-test.config.ts --mode browser-test --host 127.0.0.1 --port 5174',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
    timeout: 60000,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'phone', use: { viewport: { width: 360, height: 800 } } },
  ],
})
