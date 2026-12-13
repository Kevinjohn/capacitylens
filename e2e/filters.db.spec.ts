import { test, expect } from './dbFixtures'
import { openApp, selectShadOption, showScheduleFilters } from './browserTestKit'

test.describe('Filters', () => {
  // Covers US-FIL-01..08. Seed has 6 allocations (one tentative: Bruce's Visual Design)
  // and 5 resource rows across Design/Development/Copywriting.
  test(
    'orders filter options by their planning hierarchy',
    { tag: '@engine' },
    async ({ page }) => {
      await openApp(page)
      await showScheduleFilters(page)

      const expectOptions = async (label: string, names: string[]) => {
        await page.getByLabel(label).click()
        await expect(page.getByRole('option')).toHaveText(names)
        await page.keyboard.press('Escape')
      }

      await expectOptions('Filter by discipline', [
        'All disciplines',
        'Design',
        'Development',
        'Copywriting',
      ])
      await expectOptions('Filter by client', [
        'All clients',
        'Internal',
        'LexCorp',
        'Queen Consolidated',
      ])
      await expectOptions('Filter by project', [
        'All projects',
        'LexCorp / Metropolis Rebrand',
        'Queen Consolidated / Project Watchtower',
      ])
      await expectOptions('Filter by activity', [
        'All activities',
        'Internal — All',
        'Admin / Internal',
        'All projects — All',
        'Design',
        'Workshop',
      ])
    }
  )
  test('searches resources by name and hides non-matching rows', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await expect(page.getByTestId('scheduler-row').filter({ hasText: 'Clark Kent' })).toBeVisible()
    await page.getByLabel('Search people').fill('Bruce')
    await expect(page.getByTestId('scheduler-row').filter({ hasText: 'Bruce Wayne' })).toBeVisible()
    await expect(page.getByTestId('scheduler-row').filter({ hasText: 'Clark Kent' })).toHaveCount(0)
  })
  test('filters the schedule by discipline', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await selectShadOption(page.getByLabel('Filter by discipline'), {
      label: 'Development',
    })
    await expect(page.getByTestId('scheduler-row').filter({ hasText: 'Clark Kent' })).toBeVisible()
    await expect(page.getByTestId('scheduler-row').filter({ hasText: 'Bruce Wayne' })).toHaveCount(
      0
    )
  })
  test('filters bars to a client', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await selectShadOption(page.getByLabel('Filter by client'), {
      label: 'LexCorp',
    })
    await expect(
      page.getByTestId('allocation-bar').filter({ hasText: 'Brand System' })
    ).toBeVisible()
    await expect(page.getByTestId('allocation-bar')).toHaveCount(1)
    await page.getByLabel('Show unallocated').check()
    await expect(page.locator('[data-testid="scheduler-row"][data-dimmed]').first()).toBeVisible()
  })
  test('filters the schedule to a single project', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await selectShadOption(page.getByLabel('Filter by project'), 'p-brand')
    await expect(page.getByTestId('allocation-bar')).toHaveCount(1)
  })
  test('hides tentative bars while capacity still counts them', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await expect(page.getByTestId('allocation-bar')).toHaveCount(6)
    const before = await page.getByTestId('allocation-bar').count()
    // Scoped to the filter row: allocation bars are buttons whose accessible name says "Tentative".
    const tentative = page
      .getByTestId('scheduler-filter-controls')
      .getByRole('button', { name: 'Tentative', exact: true })
    await expect(tentative).toHaveAttribute('aria-pressed', 'true')
    await tentative.click()
    await expect(tentative).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('allocation-bar')).toHaveCount(before - 1)
    await expect(page.getByTestId('over-marker').first()).toBeVisible()
  })
  test('clears all active filters with the Clear Filters button', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await expect(page.getByTestId('allocation-bar')).toHaveCount(6)
    const all = await page.getByTestId('allocation-bar').count()
    const clear = page.getByRole('button', { name: 'Clear Filters' })
    await expect(clear).toBeVisible()
    await expect(clear).toBeDisabled()
    await expect(clear).toHaveAttribute('data-variant', 'outline')
    await selectShadOption(page.getByLabel('Filter by project'), 'p-brand')
    await expect(page.getByTestId('allocation-bar')).toHaveCount(1)
    await expect(clear).toBeEnabled()
    await expect(clear).toHaveAttribute('data-variant', 'danger-soft')
    await expect(clear.locator('.lucide-trash-2')).toHaveAttribute('aria-hidden', 'true')
    await clear.click()
    await expect(page.getByTestId('allocation-bar')).toHaveCount(all)
    await expect(clear).toBeDisabled()
  })

  test('keeps the collapsed filter name, count and clear action reachable on a phone width', async ({
    page,
  }) => {
    await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
    await openApp(page)
    await showScheduleFilters(page)
    await selectShadOption(page.getByLabel('Filter by project'), 'p-brand')
    await page.getByRole('button', { name: 'Hide filters' }).click()
    await page.setViewportSize({ width: 320, height: 568 })

    const summary = page.getByTestId('active-filter-summary')
    const clear = page.getByRole('button', { name: 'Clear Filters' })
    await expect(summary).toContainText('Metropolis Rebrand')
    await expect(summary).toBeInViewport()
    await expect(clear).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await clear.click()
    await expect(summary).toHaveCount(0)
  })
  test('shows the filtered empty state when nothing matches', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await page.getByLabel('Search people').fill('nobody-matches-this')
    await expect(page.getByTestId('scheduler-empty')).toBeVisible()
    await expect(page.getByTestId('scheduler-empty')).toContainText(/match the current filters/i)
    // The empty state offers an in-context "Clear filters" button (also the focusable element that
    // keeps the scrollable grid axe-clean): clicking it clears the search and the schedule returns.
    await page.getByTestId('scheduler-empty').getByRole('button', { name: 'Clear filters' }).click()
    await expect(page.getByTestId('scheduler-empty')).toBeHidden()
    await expect(page.getByTestId('allocation-bar').first()).toBeVisible()
  })
  test('filters the schedule to an all-projects activity (the activity lens)', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await selectShadOption(page.getByLabel('Filter by activity'), 'kind:allProjects')
    await expect(page.getByTestId('allocation-bar').filter({ hasText: 'Design' })).toBeVisible()
    await expect(page.getByTestId('allocation-bar')).toHaveCount(1)
  })
  test('the activity lens is mutually exclusive with the client / project lens', async ({
    page,
  }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await selectShadOption(page.getByLabel('Filter by project'), 'p-brand')
    await expect(page.getByLabel('Filter by project')).toHaveText('LexCorp / Metropolis Rebrand')
    await selectShadOption(page.getByLabel('Filter by activity'), 'kind:allProjects')
    await expect(page.getByLabel('Filter by project')).toHaveText('All projects')

    await selectShadOption(page.getByLabel('Filter by project'), 'p-brand')
    await expect(page.getByLabel('Filter by activity')).toHaveText('All activities')
  })
})
