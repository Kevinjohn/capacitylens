import { test, expect } from './dbFixtures'
import {
  AUTH_PASSWORD,
  BOOTSTRAP_ADMIN,
  bootstrapOrg,
  createTestMember,
  createTestPerson,
  signUpUser,
} from './authTestKit'
import { openApp, waitForAppLanding } from './browserTestKit'
import { requireStateRows, serverState } from './serverTestState'

// Real server actions update both the scheduler and active list.
// Each action must update the scheduler and active list together.

const RESOURCE = 'Barry Allen'

test.describe('Archived views and anonymisation', () => {
  test('archive a resource → it vanishes from the schedule + active list → restore from Archived → re-archive → anonymise', async ({
    page,
    request,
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

    await page
      .getByTestId('settings-company-anonymise')
      .getByRole('button', { name: 'Anonymise all people', exact: true })
      .click()
    await page
      .getByRole('dialog', { name: 'Anonymise all people?', exact: true })
      .getByRole('button', { name: 'Anonymise all people', exact: true })
      .click()
    await page.getByLabel('Password').fill(BOOTSTRAP_ADMIN.password)
    await page
      .getByRole('dialog', { name: "Confirm it's you" })
      .getByRole('button', { name: 'Continue' })
      .click()
    const done = page.getByRole('dialog', { name: 'People anonymised' })
    await expect(done).toContainText('All people in this company have been anonymised.')
    const reloaded = page.waitForEvent('load')
    await done.getByRole('button', { name: 'Reload' }).click()
    await reloaded
    await waitForAppLanding(page, page.locator('#main'))

    const resources = requireStateRows(await serverState(request), 'resources') as Array<{
      id: string
      kind?: string
      name: string
      jobTitle?: string
      avatarUrl?: string | null
    }>
    const people = resources.filter((row) => row.kind === 'person')
    expect(people.length).toBeGreaterThan(0)
    for (const person of people) {
      expect(person.name).toMatch(/^Removed person/)
      expect(person.jobTitle).toBe('Removed resource')
      expect(person.avatarUrl).toBeNull()
    }
  })
})

test.describe('Archived views role permissions', () => {
  test.use({ authenticated: false })

  test('an Editor rediscovers an archived resource after reload and restores it from the Archived view', async ({
    page,
    request,
  }) => {
    const stamp = Date.now()
    const owner = await signUpUser(`archive-owner-${stamp}@capacitylens.dev`)
    const editor = await signUpUser(`archive-editor-${stamp}@capacitylens.dev`)
    const companyId = await bootstrapOrg(request, owner.cookie, `Wayne Archive ${stamp}`)
    await createTestPerson(request, owner.cookie, companyId, {
      id: crypto.randomUUID(),
      name: 'Barry Allen',
      jobTitle: 'Designer',
    })
    createTestMember(companyId, editor.email, 'editor')

    await page.goto('/')
    await page.getByLabel('Email').fill(editor.email)
    await page.getByLabel('Password').fill(AUTH_PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
    await page.getByRole('link', { name: 'Resources', exact: true }).click()
    const active = page.getByTestId('resource-row').filter({ hasText: 'Barry Allen' })
    await active.getByRole('button', { name: 'Archive Barry Allen' }).click()
    await page
      .getByRole('alertdialog', { name: 'Archive resource?' })
      .getByRole('button', { name: 'Archive', exact: true })
      .click()
    await expect(active).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Active', exact: true })).toBeVisible()
    await expect(page.getByTestId('archived-row')).toHaveCount(0)
    const archivedTab = page.getByRole('tab', { name: 'Archived', exact: true })
    await archivedTab.click()
    await expect(archivedTab).toHaveAttribute('aria-selected', 'true')
    await expect(archivedTab).toBeFocused()
    const archived = page.getByTestId('archived-row').filter({ hasText: 'Barry Allen' })
    await expect(archived).toBeVisible()
    await expect(archived.getByRole('button', { name: /Anonymise/ })).toHaveCount(0)
    await expect(archived.getByText('Designer', { exact: true })).toHaveCount(0)
    await archived.getByRole('button', { name: 'Restore Barry Allen' }).click()
    await expect(archived).toHaveCount(0)
    await expect(active).toBeVisible()
    await expect(page.getByRole('region', { name: 'Active', exact: true })).toBeFocused()
    await page.getByRole('link', { name: 'Schedule', exact: true }).click()
    await expect(page.getByTestId('scheduler-row').filter({ hasText: 'Barry Allen' })).toBeVisible()
  })
})
