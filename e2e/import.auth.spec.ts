import { test, expect } from './dbFixtures'
import type { APIRequestContext, Page } from './dbFixtures'
import type { CompanyExport } from '@capacitylens/shared/data/companyExport'
import type { AppData } from '@capacitylens/shared/types/entities'
import { AUTH_API, AUTH_PASSWORD, bootstrapOrg, signUpUser } from './authTestKit'
import { waitForAppLanding } from './browserTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

const STAMP = Date.now()
const OWNER = `transfer-owner-${STAMP}@capacitylens.dev`
const COMPANY = `Wayne Transfer Studio ${STAMP}`

async function companyState(
  request: APIRequestContext,
  cookie: string,
  companyId: string
): Promise<AppData> {
  const response = await request.get(
    `${AUTH_API}/api/v1/state?companyId=${encodeURIComponent(companyId)}&includeInactive=1`,
    {
      headers: { cookie },
    }
  )
  expect(response.status()).toBe(200)
  return ((await response.json()) as { data: AppData }).data
}

async function companyExport(
  request: APIRequestContext,
  cookie: string,
  companyId: string
): Promise<CompanyExport> {
  const response = await request.get(`${AUTH_API}/api/v1/companies/${companyId}/export`, {
    headers: { cookie },
  })
  expect(response.status()).toBe(200)
  return (await response.json()) as CompanyExport
}

async function chooseFile(page: Page, document: CompanyExport) {
  await page.getByTestId('import-input').setInputFiles({
    name: 'wayne-transfer.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(document, null, 2)),
  })
  // The preview and the replacement are one dialog; it offers Replace data once the preview loads.
  const dialog = page.getByRole('dialog', { name: 'Import data?' })
  await expect(dialog.getByRole('button', { name: 'Replace data' })).toBeVisible()
}

test('an Owner previews, cancels, then confirms one password-bound company import', async ({
  page,
  request,
}) => {
  const owner = await signUpUser(OWNER, 'Bruce Wayne')
  const companyId = await bootstrapOrg(request, owner.cookie, COMPANY)
  const document = await companyExport(request, owner.cookie, companyId)
  const company = document.data.companies[0]
  if (!company) throw new Error('The company export is empty.')
  company.name = `Wayne Transfer Restored ${STAMP}`

  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(OWNER)
  await page.getByLabel('Password').fill(AUTH_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await waitForAppLanding(page, page.locator('#main'))
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
  await page.getByRole('button', { name: 'Import and export', exact: true }).click()

  await chooseFile(page, document)
  await page
    .getByRole('dialog', { name: 'Import data?' })
    .getByRole('button', { name: 'Cancel' })
    .click()
  expect((await companyState(request, owner.cookie, companyId)).companies[0]?.name).toBe(COMPANY)

  await chooseFile(page, document)
  await page.getByRole('button', { name: 'Replace data' }).click()
  await expect(
    page.getByText('Enter your current password to confirm this specific action.', {
      exact: false,
    })
  ).toBeVisible()
  await page.getByLabel('Password').fill(AUTH_PASSWORD)
  await page.getByTestId('password-confirmation-submit').click()
  await expect
    .poll(async () => (await companyState(request, owner.cookie, companyId)).companies[0]?.name)
    .toBe(company.name)
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Company name' })).toHaveValue(company.name)
})
