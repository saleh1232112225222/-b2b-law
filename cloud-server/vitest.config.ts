import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 120000,
    include: ['src/**/__tests__/**/*.test.ts'],
    env: {
      DATABASE_URL: process.env.TEST_POSTGRES_REPORTS_URL || 'postgresql://127.0.0.1:1/isolated_test_required',
      JWT_SECRET: 'test-jwt-secret-for-b2b-law-reports'
    }
  }
})
