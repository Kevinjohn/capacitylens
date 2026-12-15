import { expect, test } from './fixtures'
import {
  AUTH_API,
  AUTH_PASSWORD,
  bootstrapOrg,
  createTestPerson,
  createTestMember,
  signUpUser,
} from './authTestKit'
import { waitForAppLanding } from './browserTestKit'

const suffix = Date.now()

test('an Owner archives, restores and anonymises a resource, then anonymises all people', async ({
  page,
  request,
}) => {
  const email = `bruce-wayne-lifecycle-${suffix}@capacitylens.dev`
  const owner = await signUpUser(email, 'Bruce Wayne')
  const companyId = await bootstrapOrg(request, owner.cookie, `Wayne Lifecycle Studio ${suffix}`)
  const resources = [
    { id: crypto.randomUUID(), name: 'Barry Allen' },
    { id: crypto.randomUUID(), name: 'Clark Kent' },
  ]
  for (const resource of resources) {
    await createTestPerson(request, owner.cookie, companyId, { ...resource, jobTitle: 'Planner' })
  }

  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(AUTH_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await waitForAppLanding(page, page.locator('#main'))
  await page.getByRole('link', { name: 'Resources' }).click()

  const row = page.getByTestId('resource-row').filter({ hasText: 'Barry Allen' })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'Archive Barry Allen' }).click()
  await page
    .getByRole('alertdialog', { name: 'Archive resource?' })
    .getByRole('button', { name: 'Archive' })
    .click()
  const archivedView = page.getByRole('tab', { name: 'Archived', exact: true })
  await archivedView.click()
  await expect(archivedView).toHaveAttribute('aria-selected', 'true')
  await expect(archivedView).toBeFocused()
  const archive = page.getByTestId('archived-resources-section')
  const archived = archive.getByTestId('archived-row').filter({ hasText: 'Barry Allen' })
  await expect(archived).toBeVisible()
  await archived.getByRole('button', { name: 'Restore Barry Allen' }).click()
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'Archive Barry Allen' }).click()
  await page
    .getByRole('alertdialog', { name: 'Archive resource?' })
    .getByRole('button', { name: 'Archive' })
    .click()
  await archivedView.click()
  await archive
    .getByTestId('archived-row')
    .filter({ hasText: 'Barry Allen' })
    .getByRole('button', { name: 'Anonymise Barry Allen' })
    .click()
  await page
    .getByRole('alertdialog', { name: 'Anonymise resource?' })
    .getByRole('button', { name: 'Anonymise' })
    .click()
  await expect(
    archive.getByTestId('archived-row').filter({ hasText: /Removed person/ })
  ).toBeVisible()

  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
  await page
    .getByTestId('settings-company-anonymise')
    .getByRole('button', { name: 'Anonymise all people', exact: true })
    .click()
  await page
    .getByRole('dialog', { name: 'Anonymise all people?', exact: true })
    .getByRole('button', { name: 'Anonymise all people', exact: true })
    .click()
  await page.getByLabel('Password').fill(AUTH_PASSWORD)
  await page
    .getByRole('dialog', { name: "Confirm it's you" })
    .getByRole('button', { name: 'Continue' })
    .click()
  // The commit is confirmed before the page reloads.
  const done = page.getByRole('dialog', { name: 'People anonymised' })
  await expect(done).toContainText('All people in this company have been anonymised.')
  const reloaded = page.waitForEvent('load')
  await done.getByRole('button', { name: 'Reload' }).click()
  await reloaded
  await waitForAppLanding(page, page.locator('#main'))

  const stateResponse = await request.get(
    `${AUTH_API}/api/v1/companies/${encodeURIComponent(companyId)}/export`,
    {
      headers: { cookie: owner.cookie },
    }
  )
  expect(stateResponse.status()).toBe(200)
  const state = (
    (await stateResponse.json()) as {
      data: {
        companies: Array<{ id: string }>
        resources: Array<{ id: string; name: string; jobTitle: string; avatarUrl: string | null }>
      }
    }
  ).data
  expect(state.companies.some((company) => company.id === companyId)).toBe(true)
  for (const resource of resources) {
    const scrubbed = state.resources.find((row) => row.id === resource.id)
    expect(scrubbed?.name).toMatch(/^Removed person/)
    expect(scrubbed?.jobTitle).toBe('Removed resource')
    expect(scrubbed?.avatarUrl).toBeNull()
  }
})

// The authenticated counterpart to archived.spec.ts proves reload discovery and restoration as Editor.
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
