import { test, expect } from './dbFixtures'
import { openApp } from './browserTestKit'

// Covers US-SET-06. Placeholders are a per-company view pref (`placeholdersEnabled` on the active
// Account, absent = false), default off, hidden everywhere out of the box, but their data is
// untouched and returns when the switch goes on. The seed has one placeholder (r-ph-designer,
// role "Senior Designer", bound to Project Watchtower) so the toggle is demonstrable.
test.describe('Placeholders (per-company pref, default off)', () => {
  test('hidden by default: the seeded placeholder is absent from the schedule and Resources list', async ({
    page,
  }) => {
    await openApp(page)
    await expect(page.locator('[data-resource-id="r-ph-designer"]')).toHaveCount(0)
    await expect(page.getByTestId('scheduler-row').filter({ hasText: 'Placeholder' })).toHaveCount(
      0
    )

    await page.getByRole('link', { name: 'Resources' }).click()
    await expect(page.getByRole('heading', { name: 'Placeholders' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Add placeholder' })).toHaveCount(0)
  })

  test('turning it on in Settings reveals the placeholder with a "?" avatar and "Placeholder" name', async ({
    page,
  }) => {
    await openApp(page, '/settings#scheduling-features')
    const toggle = page.getByRole('switch', { name: 'Show placeholders' })
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')

    await page.getByRole('link', { name: 'Resources' }).click()
    await expect(page.getByRole('heading', { name: 'Placeholders' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add placeholder' })).toBeVisible()
    const phRow = page.getByTestId('resource-row').filter({ hasText: 'Senior Designer' })
    await expect(phRow.getByText('Placeholder', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Add placeholder' }).click()
    await expect(page.getByRole('group', { name: 'Working days' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Cancel' }).click()

    // Schedule now shows the placeholder lane. The name + "?" avatar live in the row header (the
    // left sticky column), a sibling of the [data-resource-id] gridcell, so scope to the whole
    // scheduler-row that contains this placeholder's lane, then assert the header content.
    await page.getByRole('link', { name: 'Schedule' }).click()
    await expect(page.locator('[data-resource-id="r-ph-designer"]')).toBeVisible()
    const phScheduleRow = page
      .getByTestId('scheduler-row')
      .filter({ has: page.locator('[data-resource-id="r-ph-designer"]') })
    const header = phScheduleRow.getByRole('rowheader')
    await expect(header.getByText('Placeholder', { exact: true })).toBeVisible()
    await expect(header.getByText('?', { exact: true })).toBeVisible()
  })

  test(
    'the choice survives navigation and a server-backed reload',
    { tag: '@engine' },
    async ({ page }) => {
      await openApp(page, '/settings#scheduling-features')
      await page.getByRole('switch', { name: 'Show placeholders' }).click()
      await page.getByRole('link', { name: 'Schedule' }).click()
      await page.getByRole('link', { name: 'Settings', exact: true }).click()
      await page.getByRole('link', { name: 'Scheduling features', exact: true }).click()
      await page.reload()
      await expect(page.getByRole('switch', { name: 'Show placeholders' })).toHaveAttribute(
        'aria-checked',
        'true'
      )
    }
  )
})
