import { test, expect } from './dbFixtures'
import { openApp } from './browserTestKit'

// Real server actions update both the scheduler and active list.
// Each action must update the scheduler and active list together.

const RESOURCE = 'Barry Allen'

test.describe('Archived views and anonymisation', () => {
  test('archive a resource → it vanishes from the schedule + active list → restore from Archived → re-archive → anonymise', async ({
    page,
  }) => {
    await openApp(page, '/resources')

    const listRow = page.getByTestId('resource-row').filter({ hasText: RESOURCE })
    await expect(listRow).toBeVisible()

    await listRow.getByRole('button', { name: `Archive ${RESOURCE}` }).click()
    const archiveDialog = page.getByRole('alertdialog', { name: 'Archive resource?' })
    await expect(archiveDialog).toBeVisible()
    await archiveDialog.getByRole('button', { name: 'Archive', exact: true }).click()

    await expect(page.getByTestId('resource-row').filter({ hasText: RESOURCE })).toHaveCount(0)

    await page.goto('/resources#archive-group-studio')
    await expect(page.getByRole('tab', { name: 'Archived', exact: true })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    await expect(page.locator('#archive-group-studio')).toBeInViewport()
    await expect(page.locator('#archive-group-studio')).not.toBeFocused()
    const activeView = page.getByRole('tab', { name: 'Active', exact: true })
    await activeView.click()
    await expect(activeView).toHaveAttribute('aria-selected', 'true')
    await expect(activeView).toBeFocused()
    await expect(page).toHaveURL(/\/resources$/)
    const archivedView = page.getByRole('tab', { name: 'Archived', exact: true })
    await archivedView.click()
    await expect(archivedView).toHaveAttribute('aria-selected', 'true')
    await expect(archivedView).toBeFocused()
    let section = page.getByTestId('archived-resources-section')
    await expect(section).toBeVisible()
    let archivedRow = section.getByTestId('archived-row').filter({ hasText: RESOURCE })
    await expect(archivedRow).toBeVisible()

    await page.getByRole('link', { name: 'Schedule' }).click()
    await expect(page.getByTestId('scheduler-row').filter({ hasText: RESOURCE })).toHaveCount(0)

    await page.getByRole('link', { name: 'Resources' }).click()
    await archivedView.click()
    section = page.getByTestId('archived-resources-section')
    archivedRow = section.getByTestId('archived-row').filter({ hasText: RESOURCE })

    await archivedRow.getByRole('button', { name: `Restore ${RESOURCE}` }).click()
    await expect(section.getByTestId('archived-row').filter({ hasText: RESOURCE })).toHaveCount(0)
    await page.getByRole('link', { name: 'Schedule' }).click()
    await expect(page.getByTestId('scheduler-row').filter({ hasText: RESOURCE })).toBeVisible()
    await page.getByRole('link', { name: 'Resources' }).click()
    await expect(page.getByTestId('resource-row').filter({ hasText: RESOURCE })).toBeVisible()

    await page
      .getByTestId('resource-row')
      .filter({ hasText: RESOURCE })
      .getByRole('button', { name: `Archive ${RESOURCE}` })
      .click()
    await page
      .getByRole('alertdialog', { name: 'Archive resource?' })
      .getByRole('button', { name: 'Archive', exact: true })
      .click()

    await archivedView.click()
    const section2 = page.getByTestId('archived-resources-section')
    const archivedRow2 = section2.getByTestId('archived-row').filter({ hasText: RESOURCE })
    await expect(archivedRow2).toBeVisible()
    await archivedRow2.getByRole('button', { name: `Anonymise ${RESOURCE}` }).click()
    const anonymiseDialog = page.getByRole('alertdialog', { name: 'Anonymise resource?' })
    await expect(anonymiseDialog).toBeVisible()
    await anonymiseDialog.getByRole('button', { name: 'Anonymise', exact: true }).click()

    await expect(section2.getByTestId('archived-row').filter({ hasText: RESOURCE })).toHaveCount(0)
    await expect(
      section2.getByTestId('archived-row').filter({ hasText: /Removed person/ })
    ).toBeVisible()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Deleted items' })).toHaveCount(0)
  })
})
