import { test, expect } from './dbFixtures'
import { AUTH_API, AUTH_PASSWORD, bootstrapOrg, signUpUser } from './authTestKit'
import { waitForAppLanding } from './browserTestKit'
import type { AppData } from '@capacitylens/shared/types/entities'
import type { APIRequestContext, Page } from './dbFixtures'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

const STAMP = Date.now()
const OWNER = `csv-owner-${STAMP}@capacitylens.dev`
const COMPANY = `Metropolis CSV Studio ${STAMP}`

async function companyState(
  request: APIRequestContext,
  cookie: string,
  companyId: string
): Promise<AppData> {
  const response = await request.get(
    `${AUTH_API}/api/v1/companies/${encodeURIComponent(companyId)}/export`,
    { headers: { cookie } }
  )
  expect(response.status()).toBe(200)
  return ((await response.json()) as { data: AppData }).data
}

async function openCsvDialog(page: Page) {
  await page.getByTestId('import-csv').click()
  const dialog = page.getByRole('dialog', { name: 'Import from CSV' })
  await expect(dialog).toBeVisible()
  return dialog
}

test('previews and imports people, clients and projects from CSV while blocking errored rows', async ({
  page,
  request,
}) => {
  const owner = await signUpUser(OWNER, 'Clark Kent')
  const companyId = await bootstrapOrg(request, owner.cookie, COMPANY)

  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(OWNER)
  await page.getByLabel('Password').fill(AUTH_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await waitForAppLanding(page, page.locator('#main'))
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
  await page.getByRole('button', { name: 'Import and export', exact: true }).click()

  // Invalid formula row blocks commit until fixed.
  let dialog = await openCsvDialog(page)
  await dialog.getByTestId('csv-import-input').setInputFiles({
    name: 'bad-people.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,job_title\n"=SUM(1,2)",Analyst\n'),
  })
  await expect(dialog.getByTestId('csv-preview-summary')).toContainText(
    '0 to add · 0 skipped · 1 errors'
  )
  await expect(dialog.getByTestId('csv-import-submit')).toBeDisabled()

  // Valid people CSV commits cleanly.
  await dialog.getByTestId('csv-import-input').setInputFiles({
    name: 'people.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        'name,job_title,employment_type,working_hours_per_day,working_days,discipline,colour',
        'Diana Prince,Lead Designer,permanent,8,Mon;Tue;Wed;Thu;Fri,Design,#2d75da',
        'Barry Allen,Frontend Developer,freelancer,7.5,Mon;Tue;Wed;Thu,Engineering,#3ace6b',
      ].join('\n')
    ),
  })
  await expect(dialog.getByTestId('csv-preview-summary')).toContainText(
    '2 to add · 0 skipped · 0 errors'
  )
  await dialog.getByTestId('csv-import-submit').click()
  await expect(dialog).toBeHidden()

  // Import clients next.
  dialog = await openCsvDialog(page)
  await dialog.getByRole('radio', { name: 'Clients' }).click()
  await dialog.getByTestId('csv-import-input').setInputFiles({
    name: 'clients.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,colour\nDaily Planet,#e65621\n'),
  })
  await expect(dialog.getByTestId('csv-preview-summary')).toHaveText(
    '1 to add · 0 skipped · 0 errors'
  )
  await dialog.getByTestId('csv-import-submit').click()
  await expect(dialog).toBeHidden()

  // Import projects referencing the imported client.
  dialog = await openCsvDialog(page)
  await dialog.getByRole('radio', { name: 'Projects' }).click()
  await dialog.getByTestId('csv-import-input').setInputFiles({
    name: 'projects.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,client,colour\nMetropolis Rebrand,Daily Planet,#da2d92\n'),
  })
  await expect(dialog.getByTestId('csv-preview-summary')).toHaveText(
    '1 to add · 0 skipped · 0 errors'
  )
  await dialog.getByTestId('csv-import-submit').click()
  await expect(dialog).toBeHidden()

  await expect
    .poll(async () => {
      const state = await companyState(request, owner.cookie, companyId)
      return {
        people: state.resources.map((row) => row.name).sort(),
        disciplines: state.disciplines.map((row) => row.name).sort(),
        clients: state.clients
          .filter((row) => row.builtin !== true)
          .map((row) => row.name)
          .sort(),
        projects: state.projects.map((row) => row.name).sort(),
      }
    })
    .toEqual({
      people: ['Barry Allen', 'Diana Prince'],
      disciplines: ['Design', 'Engineering'],
      clients: ['Daily Planet'],
      projects: ['Metropolis Rebrand'],
    })
})
