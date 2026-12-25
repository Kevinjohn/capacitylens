import { test, expect } from './dbFixtures'
import { API, serverState, requireStateRows } from './serverTestState'
import { openFirstCompanySetup, finishFirstCompanySetup } from './firstCompanyTestKit'
import { settledSchedulerLeftDate } from './browserTestKit'
import type { Page } from '@playwright/test'
import { masqueradeTokenHeaders } from './authTestKit'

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

// The server rejects direct typed updates to frozen calendar fields. Settings keeps those values
// read-only while allowing the company name and language to be edited.

test.describe('database-backed frozen company settings (P1.14)', () => {
  test('direct PATCHes of frozen calendar fields are rejected while company language accepts shipped locales only', async ({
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

    // Company language is editable to shipped locales; unsupported values fail schema validation with 422.
    const unsupportedLanguage = await request.post(
      `${API}/api/v1/companies/${company.id}/planning/mutations`,
      {
        headers: await masqueradeTokenHeaders(request, undefined, API),
        data: {
          mutationId: crypto.randomUUID(),
          intent: { operation: 'settings.update', changes: { language: 'xx-unsupported' } },
        },
      }
    )
    expect(unsupportedLanguage.status()).toBe(422)

    const supportedLanguage = await request.post(
      `${API}/api/v1/companies/${company.id}/planning/mutations`,
      {
        headers: await masqueradeTokenHeaders(request, undefined, API),
        data: {
          mutationId: crypto.randomUUID(),
          intent: { operation: 'settings.update', changes: { language: 'en' } },
        },
      }
    )
    expect(supportedLanguage.status()).toBe(200)

    const after = await serverState(request)
    const updatedCompany = requireStateRows(after, 'companies')[0]
    if (updatedCompany === undefined) throw new Error('Server state must retain the seeded company')
    expect(updatedCompany.language).toBe('en')
    expect(updatedCompany).toMatchObject({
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
    await expect(page.getByLabel('Week starts on')).toHaveValue('1')
    const zone = page.getByLabel('Time zone', { exact: true })
    // Native first-install setup uses the explicit GMT default, even in a London browser.
    await expect(zone).toHaveValue('Etc/GMT')
    await expect(zone.getByRole('option', { name: 'GMT (UTC+00:00)', exact: true })).toHaveCount(1)
    await expect(zone.getByRole('option', { name: /London.*Europe\/London/ })).toHaveCount(1)
    await zone.selectOption('America/New_York')
    await expect(zone).toHaveValue('America/New_York')
    await page.getByLabel('Week starts on').selectOption('0')
    await zone.selectOption('Europe/London')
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
