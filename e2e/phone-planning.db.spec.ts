import { expect, test } from './dbFixtures'
import { freezeBrowserDate, waitForAppLanding } from './browserTestKit'

test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, reducedMotion: 'reduce' })

test(
  'finds available people and opens their bookings by touch',
  { tag: '@engine' },
  async ({ page }) => {
    await freezeBrowserDate(page)
    await page.goto('/')
    await expect(page.getByTestId('scheduler-grid')).toBeAttached()
    await page
      .getByRole('dialog', { name: 'Best in landscape' })
      .getByRole('button', { name: 'Got it' })
      .tap()
    await waitForAppLanding(page, page.locator('#main'))
    await page.locator('[data-sidebar="trigger"]').tap()
    await page.getByRole('link', { name: 'Overview' }).tap()
    const available = page.getByRole('button', { name: 'Has availability' })
    await available.tap()
    await expect(available).toHaveAttribute('aria-pressed', 'true')
    const person = page.getByRole('button', { name: "View Bruce Wayne's schedule BW" })
    await expect(person).toBeInViewport()
    await person.tap()
    const sheet = page.getByRole('dialog', { name: "Bruce Wayne's schedule" })
    await expect(sheet).toBeVisible()
    await expect(sheet).toContainText('Visual Design')
    await expect(sheet).toContainText('Long weekend')
    await sheet.getByRole('button', { name: 'Close', exact: true }).tap()
    await expect(sheet).toBeHidden()
    await expect(available).toHaveAttribute('aria-pressed', 'true')
    await page.locator('[data-sidebar="trigger"]').tap()
    await page.getByRole('link', { name: 'Schedule', exact: true }).tap()
    const group = page.getByTestId('discipline-group').first()
    const heading = group.getByRole('rowheader')
    const summary = group.locator('[title*="avg utilisation"]')
    await expect(summary.locator('[aria-hidden="true"]')).toBeVisible()
    await expect(summary).toBeInViewport()
    const edge = await heading.evaluate((el) => el.getBoundingClientRect().right)
    await expect
      .poll(() => summary.evaluate((el) => el.getBoundingClientRect().left))
      .toBeGreaterThanOrEqual(edge)
    await page.getByRole('button', { name: 'Show filters' }).tap()
    const search = page.getByLabel('Search people')
    await search.fill('Clark')
    await expect(person).toHaveCount(0)
    await expect(page.getByRole('button', { name: /View Clark Kent/ })).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).tap()
    await expect(person).toBeVisible()
    await expect(search).toHaveValue('')
  }
)
