import { expect, type Page, test } from '@playwright/test'
import { expectTapTarget } from './tapTarget.js'

// src/lessons/index.ts registry order; the picker lists exactly these, one card each (#43).
const LESSONS = [
  { id: 'mae-kong', mataka: 'แม่กง', mascot: 'น้องลิง' },
  { id: 'mae-kom', mataka: 'แม่กม', mascot: 'น้องส้ม' },
  { id: 'mae-kon', mataka: 'แม่กน', mascot: 'น้องส้ม' },
  { id: 'mae-kok', mataka: 'แม่กก', mascot: 'น้องนก' },
  { id: 'mae-kop', mataka: 'แม่กบ', mascot: 'น้องกบ' },
]

const cards = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('link')
const card = (page: Page, mataka: string) => page.getByRole('link', { name: new RegExp(`^${mataka} `) })
const KEY = 'thai-spelling:lesson-session'

/** A Session already under way on `lessonId`, as the Session store saves it. */
const stored = (lessonId: string, currentStep: number) =>
  JSON.stringify({
    state: {
      session: { lessonId, currentStep, visitedSteps: [1, currentStep], completedSteps: [], activities: {}, startedAt: '2026-11-06T00:00:00.000Z' },
      musicOn: true,
    },
    version: 1,
  })

const seed = (page: Page, lessonId: string, currentStep: number) =>
  page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) localStorage.setItem(key, value)
      sessionStorage.setItem('seeded', '1')
    },
    [KEY, stored(lessonId, currentStep)] as const,
  )

test('/ lists exactly the registered Lessons, each card opening its cover', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('เลือกบทเรียน')
  await expect(cards(page)).toHaveCount(LESSONS.length)

  for (const { id, mataka, mascot } of LESSONS) {
    await expect(card(page, mataka)).toHaveAttribute('href', `/lesson/${id}/1`)
    await expect(card(page, mataka)).toHaveAccessibleName(new RegExp(`${mataka}.*${mascot}`))
  }

  await card(page, 'แม่กม').click()
  await expect(page).toHaveURL(/\/lesson\/mae-kom\/1$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('หน้าปก')
})

test('a Lesson with a saved Session shows that it can be resumed; others do not', async ({ page }) => {
  await seed(page, 'mae-kom', 5)
  await page.goto('/')
  await expect(card(page, 'แม่กม')).toHaveAccessibleName(/เรียนต่อ \(ขั้น 5\)/)
  // One Session at a time: no other card offers resume.
  await expect(card(page, 'แม่กง')).not.toHaveAccessibleName(/เรียนต่อ/)
  await expect(page.getByText('เรียนต่อ (ขั้น 5)')).toHaveCount(1)
  // The card still opens the cover, where เรียนต่อ resumes the Step.
  await card(page, 'แม่กม').click()
  await expect(page).toHaveURL(/\/lesson\/mae-kom\/1$/)
})

test('a fresh browser offers no resume on any card', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText(/^เรียนต่อ/)).toHaveCount(0)
})

test('keyboard and screen reader: cards are named links in a list, their art hidden, focus visible, Enter opens one', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(LESSONS.length)
  for (const target of await cards(page).all()) {
    for (const art of await target.locator('> span').all()) await expect(art).toHaveAttribute('aria-hidden', 'true')
  }

  await page.keyboard.press('Tab')
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
  expect(focused).toMatch(/^แม่กง /)
  const outline = await page.evaluate(() => parseFloat(getComputedStyle(document.activeElement!).outlineWidth))
  expect(outline).toBeGreaterThan(0)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/lesson\/mae-kong\/1$/)
})

test('under reduced motion nothing on the picker moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
  expect(running).toBe(0)
})

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 844, height: 390 },
]) {
  test(`the picker at ${viewport.width}×${viewport.height}: every card is reachable with a ≥44px target and no page scroll`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(cards(page)).toHaveCount(LESSONS.length)

    // The document never scrolls sideways; the picker scrolls inside its own region if the cards are tall.
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflowX).toBe(0)

    for (const target of await cards(page).all()) {
      await target.scrollIntoViewIfNeeded()
      await expectTapTarget(target)
    }
  })
}
