import { test, expect } from '@playwright/test'

async function login(page: import('@playwright/test').Page) {
  await page.goto('/#/dashboard')
  await expect(page.getByText('لوحة التحكم').first()).toBeVisible()
}

test('تسجيل الخروج والعودة لصفحة الدخول', async ({ page }) => {
  await login(page)

  const logoutBtn = page.locator('button:has-text("تسجيل الخروج")')
  await expect(logoutBtn).toBeVisible({ timeout: 5000 })
  await logoutBtn.click()

  await page.waitForURL(/login/, { timeout: 10000 })
  await expect(page.getByText('تسجيل الدخول').first()).toBeVisible({ timeout: 5000 })
})

test('عدم الوصول للوحة التحكم بعد تسجيل الخروج', async ({ page }) => {
  await login(page)
  const logoutBtn = page.locator('button:has-text("تسجيل الخروج")')
  await logoutBtn.click()
  await page.waitForURL(/login/, { timeout: 10000 })

  await page.goto('/#/dashboard', { waitUntil: 'load' })
  await page.waitForTimeout(2000)
  expect(page.url()).toContain('login')
})
