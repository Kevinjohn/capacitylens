import { test, expect } from './dbFixtures'
import { openApp, selectShadOption, showScheduleFilters } from './browserTestKit'

test(
  'directory shortcuts replace stale filters and show matching bookings',
  { tag: '@engine' },
  async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await selectShadOption(page.getByLabel('Filter by discipline'), { label: 'Development' })
    const wireframes = page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' })
    await expect(wireframes).toHaveCount(0)

    await page.getByRole('link', { name: 'Projects', exact: true }).click()
    await page.getByRole('button', { name: 'View Project Watchtower in the schedule' }).click()
    await expect(wireframes).toBeVisible()
    await showScheduleFilters(page)
    await expect(page.getByLabel('Filter by project')).toContainText('Project Watchtower')

    await page.getByRole('link', { name: 'Clients', exact: true }).click()
    await page.getByRole('button', { name: 'View LexCorp in the schedule' }).click()
    await expect(page.getByTestId('allocation-bar')).toHaveCount(1)
    await expect(page.getByTestId('allocation-bar')).toContainText('Brand System')
    await showScheduleFilters(page)
    await expect(page.getByLabel('Filter by client')).toContainText('LexCorp')
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(page.getByTestId('allocation-bar')).toHaveCount(6)
  }
)
