import { defineConfig, devices } from '@playwright/test'
import dotenv from 'dotenv'
dotenv.config({ path: '.env.playwright' })

export default defineConfig({
  testDir: './tests',
  testMatch: ['**/tests/**/*.spec.ts', '**/e2e/**/*.spec.ts'],
  timeout: 30000,
  retries: 1,
  workers: 1,
  reporter: 'line',
  webServer: [
    { command: 'node cloud-server/dist/index.js', url: 'http://127.0.0.1:8080/health', timeout: 90000 },
    { command: 'npx vite preview --host 127.0.0.1 --port 4173 --strictPort', url: 'http://127.0.0.1:4173' }
  ],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true
  },
  projects: [
    // 1. Setup project
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/
    },
    // 2. Main tests project using chromium
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
        trace: 'retain-on-failure',
        // Use saved storage state
        storageState: 'playwright/.auth/admin.json'
      },
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.ts/
    }
  ]
})
