import { test, expect } from '@playwright/test'

async function login(page: import('@playwright/test').Page) {
  await page.goto('/#/dashboard')
  await expect(page.getByText('لوحة التحكم').first()).toBeVisible()
}

test('مدخل النظام يرى جميع الصفحات', async ({ page }) => {
  test.setTimeout(60000)
  await login(page)

  const pages = [
    '/dashboard',
    '/clients',
    '/defendants',
    '/poa',
    '/cases',
    '/sessions',
    '/tasks',
    '/documents',
    '/drafting',
    '/memoranda',
    '/finance',
    '/contracts',
    '/enforcement',
    '/communications',
    '/employees',
    '/settings',
    '/users',
    '/reports',
    '/archive',
    '/search',
    '/firm'
  ]

  for (const p of pages) {
    await page.goto(`/#${p}`, { waitUntil: 'load', timeout: 15000 })
    await page.waitForTimeout(800)
    const redirected = page.url().includes('login')
    console.log(`  ${redirected ? '✗' : '✓'} ${p}`)
    expect(redirected).toBe(false)
  }
})
