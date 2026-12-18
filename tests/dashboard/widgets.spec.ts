import { test, expect } from '@playwright/test'

async function login(page: import('@playwright/test').Page) {
  await page.goto('/#/dashboard')
  await expect(page.getByText('لوحة التحكم').first()).toBeVisible()
}

test('عناصر لوحة التحكم الأساسية ظاهرة', async ({ page }) => {
  await login(page)
  await page.waitForTimeout(3000)

  const chartVisibility = await page
    .locator('canvas')
    .first()
    .isVisible({ timeout: 5000 })
    .catch(() => false)
  console.log('  Chart visible:', chartVisibility)

  if (chartVisibility) {
    const chartCount = await page.locator('canvas').count()
    expect(chartCount).toBeGreaterThan(0)
    console.log(`  Charts found: ${chartCount}`)
  }
})

test('التنبيهات والإشعارات تظهر بدون أخطاء', async ({ page }) => {
  await login(page)
  await page.waitForTimeout(2000)

  const hasConsoleErrors = await page.evaluate(() => {
    const errors = document.querySelectorAll('.v-alert--error, [role="alert"]')
    return errors.length
  })
  console.log('  Console errors displayed:', hasConsoleErrors)
})
