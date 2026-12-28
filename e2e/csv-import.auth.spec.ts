import { crc32 } from 'node:zlib'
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

/** Builds a minimal stored-ZIP OOXML `.xlsx` workbook with one inline-string sheet. */
function buildMinimalXlsx(rows: string[][]): Buffer {
  const xmlEscape = (value: string) =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const colLetter = (index: number) => String.fromCharCode(65 + index)
  const sheetRows = rows
    .map(
      (cells, rowIndex) =>
        `<row r="${rowIndex + 1}">${cells
          .map(
            (cell, colIndex) =>
              `<c r="${colLetter(colIndex)}${rowIndex + 1}" t="inlineStr"><is><t>${xmlEscape(cell)}</t></is></c>`
          )
          .join('')}</row>`
    )
    .join('')

  const files: Array<{ name: string; data: Buffer }> = [
    {
      name: '[Content_Types].xml',
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
      ),
    },
    {
      name: '_rels/.rels',
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
      ),
    },
    {
      name: 'xl/workbook.xml',
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'
      ),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
      ),
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`
      ),
    },
  ]

  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0
  for (const file of files) {
    const nameBytes = Buffer.from(file.name, 'utf8')
    const checksum = crc32(file.data) >>> 0
    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(file.data.length, 18)
    localHeader.writeUInt32LE(file.data.length, 22)
    localHeader.writeUInt16LE(nameBytes.length, 26)
    localParts.push(localHeader, nameBytes, file.data)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(file.data.length, 20)
    centralHeader.writeUInt32LE(file.data.length, 24)
    centralHeader.writeUInt16LE(nameBytes.length, 28)
    centralHeader.writeUInt32LE(offset, 42)
    centralParts.push(centralHeader, nameBytes)

    offset += localHeader.length + nameBytes.length + file.data.length
  }

  const centralDirectory = Buffer.concat(centralParts)
  const endOfCentral = Buffer.alloc(22)
  endOfCentral.writeUInt32LE(0x06054b50, 0)
  endOfCentral.writeUInt16LE(files.length, 8)
  endOfCentral.writeUInt16LE(files.length, 10)
  endOfCentral.writeUInt32LE(centralDirectory.length, 12)
  endOfCentral.writeUInt32LE(offset, 16)
  return Buffer.concat([...localParts, centralDirectory, endOfCentral])
}

async function openCsvDialog(page: Page) {
  await page.getByTestId('import-csv').click()
  const dialog = page.getByRole('dialog', { name: 'Import from CSV or Excel' })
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
        'name,job_title,employment_type,working_days,discipline,colour',
        'Diana Prince,Lead Designer,permanent,Mon;Tue;Wed;Thu;Fri,Design,#2d75da',
        'Barry Allen,Frontend Developer,freelancer,Mon;Tue;Wed;Thu,Engineering,#3ace6b',
      ].join('\n')
    ),
  })
  await expect(dialog.getByTestId('csv-preview-summary')).toContainText(
    '2 to add · 0 skipped · 0 errors'
  )
  await dialog.getByTestId('csv-import-submit').click()
  await expect(dialog).toBeHidden()

  // Import clients next from an Excel (.xlsx) workbook via guarded multipart upload.
  dialog = await openCsvDialog(page)
  await dialog.getByRole('radio', { name: 'Clients' }).click()
  await dialog.getByTestId('csv-import-input').setInputFiles({
    name: 'clients.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: buildMinimalXlsx([
      ['name', 'colour'],
      ['Daily Planet', '#e65621'],
    ]),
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
