import { test, expect } from './dbFixtures'
import type { Page } from '@playwright/test'
import { openApp } from './browserTestKit'
import { buildCompanyExport, serializeCompanyExport } from '@capacitylens/shared/data/companyExport'
import { seedForCurrentWeek } from '@capacitylens/shared/data/seed'

const COMPANY_ID = 'a-studio'

function restoredDocument() {
  const document = buildCompanyExport(seedForCurrentWeek(), {
    companyId: COMPANY_ID,
    completeness: 'full',
  })
  const person = document.data.resources.find((row) => row.name === 'Bruce Wayne')
  if (!person) throw new Error('The seeded person fixture is missing.')
  person.name = 'Terry McGinnis'
  return document
}

async function importFile(page: Page, body: string) {
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Data and support', exact: true }).click()
  await page.getByRole('button', { name: 'Import and export', exact: true }).click()
  await page.getByTestId('import-input').setInputFiles({
    name: 'company-transfer.json',
    mimeType: 'application/json',
    buffer: Buffer.from(body),
  })
}

test.describe('Beta company transfer through the server', () => {
  test('starts with the seeded company', async ({ page }) => {
    await openApp(page)
    await expect(page.getByText('Bruce Wayne')).toBeVisible()
  })

  test(
    'previews a full document without writing and Cancel keeps the current company',
    { tag: '@engine' },
    async ({ page }) => {
      await openApp(page)
      await importFile(page, serializeCompanyExport(restoredDocument()))
      // One dialog shows the preview and what replacement means before any password is asked.
      const dialog = page.getByRole('dialog', { name: 'Import data?' })
      await expect(dialog.getByRole('button', { name: 'Replace data' })).toBeVisible()
      await expect(dialog).toContainText('No data has changed.')
      await expect(dialog).toContainText('company-transfer.json')
      await expect(dialog).toContainText(/replaces this company’s data/i)
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await page.getByRole('link', { name: 'Schedule', exact: true }).click()
      await expect(page.getByText('Bruce Wayne')).toBeVisible()
      await expect(page.getByText('Terry McGinnis')).toHaveCount(0)
    }
  )

  test(
    'replaces the company atomically and a reload retains the imported rows',
    { tag: '@engine' },
    async ({ page }) => {
      await openApp(page)
      await importFile(page, serializeCompanyExport(restoredDocument()))
      await page.getByRole('button', { name: 'Replace data' }).click()
      await page.getByLabel('Password', { exact: true }).fill('auth-e2e-password-2026')
      await page.getByTestId('password-confirmation-submit').click()
      await page.getByRole('link', { name: 'Schedule', exact: true }).click()
      await expect(page.getByText('Terry McGinnis')).toBeVisible()
      await expect(page.getByText('Bruce Wayne')).toHaveCount(0)
      await page.keyboard.press('Meta+z')
      await expect(page.getByText('Terry McGinnis')).toBeVisible()
      await page.reload()
      await page.getByRole('link', { name: 'Schedule', exact: true }).click()
      await expect(page.getByText('Terry McGinnis')).toBeVisible()
      await expect(page.getByText('Bruce Wayne')).toHaveCount(0)
    }
  )

  const refusals: Array<[string, string, RegExp]> = [
    ['invalid JSON', '{ "format":', /not valid CapacityLens JSON/i],
    ['unrelated JSON', '{ "hello": "world" }', /beta-native CapacityLens export/i],
    [
      'redacted document',
      serializeCompanyExport(
        buildCompanyExport(seedForCurrentWeek(), {
          companyId: COMPANY_ID,
          completeness: 'redacted',
        })
      ),
      /full|redacted/i,
    ],
    [
      'unsupported schema',
      JSON.stringify({ ...restoredDocument(), schemaVersion: 3 }),
      /unsupported/i,
    ],
  ]
  for (const [name, body, message] of refusals) {
    test(
      `refuses ${name} and preserves the current company`,
      { tag: '@engine' },
      async ({ page }) => {
        await openApp(page)
        await importFile(page, body)
        if (name !== 'invalid JSON') {
          const preview = page.getByRole('dialog', { name: 'Import data?' })
          await expect(preview.getByRole('alert')).toContainText(message)
          await page.keyboard.press('Escape')
          await expect(preview).toHaveCount(0)
        } else {
          await expect(page.locator('[data-slot="toast"]:visible')).toContainText(message)
          await expect(page.getByRole('dialog', { name: 'Import data?' })).toHaveCount(0)
        }
        await page.getByRole('link', { name: 'Schedule', exact: true }).click()
        await expect(page.getByText('Bruce Wayne')).toBeVisible()
        await expect(page.getByText('Terry McGinnis')).toHaveCount(0)
      }
    )
  }
})
