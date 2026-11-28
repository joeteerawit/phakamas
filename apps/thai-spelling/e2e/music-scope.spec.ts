import { expect, test } from '@playwright/test'
import { musicState, type StubOptions, stubAudio } from './audioStub.js'

// Background music belongs to the Lessons: the picker stays quiet even after a tap, the Lesson starts it,
// and going back to the picker stops it.
test('music plays only inside a Lesson, not on the picker', async ({ page }) => {
  await page.addInitScript(stubAudio, { mp3: 'ok', thaiVoice: true } as StubOptions)
  await page.goto('/')
  await page.getByRole('heading', { name: 'เลือกบทเรียน' }).click()
  expect(await musicState(page)).toBeNull()

  await page.getByRole('link', { name: /^แม่กง / }).click()
  await expect(page).toHaveURL(/\/lesson\/mae-kong\/1$/)
  await expect.poll(() => musicState(page)).toMatchObject({ paused: false, loop: true })

  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => musicState(page)).toMatchObject({ paused: true })
})
