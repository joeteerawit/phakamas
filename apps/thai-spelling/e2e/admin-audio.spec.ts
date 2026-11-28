import { expect, test } from '@playwright/test'

// /admin/audio needs the dev server's API (scripts/admin-audio.ts); e2e runs the built site, where it must not open.
test('the built site sends /admin/audio to the Lesson picker', async ({ page }) => {
  await page.goto('/admin/audio')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'เลือกบทเรียน' })).toBeVisible()
})
