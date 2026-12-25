import { test, expect } from './dbFixtures'
import { API, serverState, requireStateRows } from './serverTestState'
import { openFirstCompanySetup, finishFirstCompanySetup } from './firstCompanyTestKit'
import { selectShadOption, settledSchedulerLeftDate } from './browserTestKit'
import type { Page } from '@playwright/test'
import { BOOTSTRAP_ADMIN, masqueradeTokenHeaders } from './authTestKit'

async function visibleScheduleWeekday(page: Page): Promise<number> {
  await settledSchedulerLeftDate(page)
  const date = await page
    .getByTestId('scheduler-day-tier')
    .locator('[data-date]')
    .evaluateAll((cells) => {
      const edge = document
        .querySelector('[data-testid="scheduler-resource-header"]')
        ?.getBoundingClientRect().right
      if (edge === undefined) throw new Error('Schedule header is missing')
      const first = cells.find((cell) => cell.getBoundingClientRect().right > edge + 1)
      return first?.getAttribute('data-date')
    })
  if (!date) throw new Error('Schedule has no visible date')
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

// The server rejects direct typed updates to frozen calendar fields and company language. Settings
// keeps calendar values read-only while allowing Editors and higher to rename the company and
// Owners to change company language after confirming their password.

test.describe('database-backed frozen company settings (P1.14)', () => {
  test('direct PATCHes of frozen calendar fields and company language are rejected', async ({
    request,
  }) => {
    const before = await serverState(request)
    const company = requireStateRows(before, 'companies')[0]
    if (company === undefined) throw new Error('Seeded server state must include a company')

    const changes = [
      ['weekStartsOn', 1, 0],
      ['timezone', 'UTC', 'Europe/London'],
    ] as const
    for (const [field, initial, target] of changes) {
      // The fixture deliberately models legacy companies with these nullable settings unset.
      // Missing frozen fields may be initialized once; only a subsequent change is forbidden.
      const initialized = await request.post(
        `${API}/api/v1/companies/${company.id}/planning/mutations`,
        {
          headers: await masqueradeTokenHeaders(request, undefined, API),
          data: {
            mutationId: crypto.randomUUID(),
            intent: { operation: 'settings.update', changes: { [field]: initial } },
          },
        }
      )
      expect(initialized.status(), `${field} must allow one-time initialization`).toBe(200)

      const res = await request.post(`${API}/api/v1/companies/${company.id}/planning/mutations`, {
        headers: await masqueradeTokenHeaders(request, undefined, API),
        data: {
          mutationId: crypto.randomUUID(),
          intent: { operation: 'settings.update', changes: { [field]: target } },
        },
      })
      expect(res.status(), `${field} must remain frozen`).toBe(409)
    }

    // Company language cannot bypass password confirmation via ordinary settings.update.
    for (const language of ['xx-unsupported', 'en']) {
      const refused = await request.post(
        `${API}/api/v1/companies/${company.id}/planning/mutations`,
        {
          headers: await masqueradeTokenHeaders(request, undefined, API),
          data: {
            mutationId: crypto.randomUUID(),
            intent: { operation: 'settings.update', changes: { language } },
          },
        }
      )
      expect(refused.status()).toBe(422)
    }

    // Dedicated company language endpoint requires password confirmation proof.
    const unconfirmed = await request.put(`${API}/api/v1/companies/${company.id}/language`, {
      headers: await masqueradeTokenHeaders(request, undefined, API),
      data: { language: 'en', confirmationId: '' },
    })
    expect(unconfirmed.status()).toBe(403)

    // With a valid Owner password confirmation proof, updating company language succeeds.
    const confirmResponse = await request.post(`${API}/api/v1/auth/password-confirmation`, {
      headers: await masqueradeTokenHeaders(request, undefined, API),
      data: {
        action: 'change-language',
        companyId: company.id,
        intent: { language: 'en' },
        password: BOOTSTRAP_ADMIN.password,
      },
    })
    expect(confirmResponse.status()).toBe(200)
    const confirmationId = ((await confirmResponse.json()) as { data: { confirmationId: string } })
      .data.confirmationId
    const confirmed = await request.put(`${API}/api/v1/companies/${company.id}/language`, {
      headers: await masqueradeTokenHeaders(request, undefined, API),
      data: { language: 'en', confirmationId },
    })
    expect(confirmed.status()).toBe(204)

    const after = await serverState(request)
    const updatedCompany = requireStateRows(after, 'companies')[0]
    if (updatedCompany === undefined) throw new Error('Server state must retain the seeded company')
    expect(updatedCompany).toMatchObject({
      language: 'en',
      weekStartsOn: 1,
      timezone: 'UTC',
    })
  })
})
// The E2E fixture contains one company. Production selects it from the server summary and exposes
// no company picker or switching controls.
test.describe('single-company production entry', () => {
  test('the server-selected company opens directly without a picker or switch control', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Schedule' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Wayne Enterprises', exact: true })).toHaveCount(
      0
    )
    await expect(page.getByRole('button', { name: /Switch company/i })).toHaveCount(0)
    await expect(page.getByTestId('new-company-button')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'New company' })).toHaveCount(0)
  })

  test('ordinary additional company creation is rejected', async ({ request }) => {
    const res = await request.post(`${API}/api/v1/installation/company`, {
      headers: await masqueradeTokenHeaders(request, undefined, API),
      data: {
        name: 'Queen Industries',
      },
    })
    expect(res.status()).toBe(409)
    expect(await res.json()).toMatchObject({ errors: [{ code: 'E_COMPANY_SETUP_UNAVAILABLE' }] })

    // The company list refuses an installation with more than one company.
    const companies = await request.get(`${API}/api/v1/companies`)
    expect(companies.status()).toBe(200)
    expect((await companies.json()).data).toHaveLength(1)
  })
})

// First-install setup captures the one company's fixed calendar convention.
test.describe('first-install calendar settings', { tag: '@engine' }, () => {
  test.use({ contextOptions: { reducedMotion: 'reduce', timezoneId: 'Europe/London' } })

  test('captures week start and time zone, then presents company name and fixed calendar settings', async ({
    page,
  }) => {
    await openFirstCompanySetup(page)
    const weekStart = page.getByRole('combobox', { name: 'Week starts on' })
    await expect(weekStart).toHaveText('Monday')
    const zone = page.getByRole('combobox', { name: 'Time zone', exact: true })
    // Native first-install setup uses the explicit GMT default, even in a London browser.
    await expect(zone).toHaveText('GMT (UTC+00:00)')
    await zone.click()
    const zoneList = page.locator('[data-slot="select-content"][data-open]')
    await expect(
      zoneList.getByRole('option', { name: 'GMT (UTC+00:00)', exact: true })
    ).toHaveCount(1)
    await expect(zoneList.getByRole('option', { name: /London.*Europe\/London/ })).toHaveCount(1)
    await zoneList.locator('[role="option"][data-value="America/New_York"]').click()
    await expect(zone).toContainText('America/New_York')
    await selectShadOption(weekStart, '0')
    await selectShadOption(zone, 'Europe/London')
    await expect(page.getByRole('button', { name: 'New company', exact: true })).toHaveCount(0)
    await finishFirstCompanySetup(page, 'Queen Industries')
    await expect.poll(async () => visibleScheduleWeekday(page)).toBe(0)
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
    const summary = page
      .getByRole('heading', { name: 'Company details' })
      .locator('xpath=ancestor::*[@data-slot="settings-row"]')
    await expect(summary.getByRole('textbox', { name: 'Company name' })).toHaveValue(
      'Queen Industries'
    )
    await expect(summary.getByRole('row', { name: 'Week starts on Sunday' })).toBeVisible()
    await expect(
      summary.getByRole('row', { name: /Time zone London.*Europe\/London.*(?:BST|GMT)/ })
    ).toBeVisible()
    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Company name' })).toHaveValue(
      'Queen Industries'
    )
    await expect(summary.getByRole('row', { name: 'Week starts on Sunday' })).toBeVisible()
    await page.getByRole('link', { name: 'Schedule', exact: true }).click()
    await expect.poll(async () => visibleScheduleWeekday(page)).toBe(0)
  })
})
