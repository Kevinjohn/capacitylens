import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CSV_MAX_BYTES } from '@capacitylens/shared/data/csvImport'
import { PermissionContext } from '@/auth/permissionContext'
import { ImportExport } from '@/components/ImportExport'
import { downloadTextFile } from '@/lib/download'
import { createDeferred } from '@/test/createDeferred'
import { useStore } from '@/store/useStore'
import { seedTestCompanies } from '@/test/companyExport'
import { loadPlanningData, resetStoreWithCompany } from '@/test/fixtures'
import { permissionValue } from '@/test/permissionGrants'

vi.mock('@/lib/download', () => ({ downloadTextFile: vi.fn() }))

const originalPlanning = {
  refreshPlanning: useStore.getState().refreshPlanning,
  planningReadyForReplacement: useStore.getState().planningReadyForReplacement,
  suspendPlanningIntents: useStore.getState().suspendPlanningIntents,
}

const companyId = 'a-studio'

function selectCsvFile(contents: string, name = 'people.csv') {
  const input = screen.getByTestId('csv-import-input')
  Object.defineProperty(input, 'files', {
    value: [new File([contents], name, { type: 'text/csv' })],
    configurable: true,
  })
  fireEvent.change(input)
}

beforeEach(async () => {
  vi.mocked(downloadTextFile).mockClear()
  await resetStoreWithCompany(companyId)
  loadPlanningData(seedTestCompanies())
  useStore.setState({
    refreshPlanning: async () => true,
    planningReadyForReplacement: () => true,
    suspendPlanningIntents: () => () => {},
  })
})

afterEach(() => {
  useStore.setState(originalPlanning)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('CSV import flow', () => {
  it('downloads entity templates, previews rows and submits a clean import', async () => {
    const applyPayloads: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input)
        if (url.endsWith(`/api/v1/companies/${companyId}/csv-imports/preview`)) {
          return Response.json({
            data: {
              entity: 'clients',
              baseRevision: 4,
              totalRows: 2,
              counts: { create: 1, skip: 1, error: 0, disciplines: 0 },
              ignoredHeaders: ['Notes'],
              rows: [
                { rowNumber: 2, label: 'Daily Planet', outcome: 'create', reason: null },
                {
                  rowNumber: 3,
                  label: 'Wayne Enterprises',
                  outcome: 'skip',
                  reason: 'Already exists in this company.',
                },
              ],
            },
          })
        }
        if (url.endsWith(`/api/v1/companies/${companyId}/csv-imports`)) {
          const body: unknown =
            input instanceof Request
              ? await input.clone().json()
              : JSON.parse(String(init?.body ?? '{}'))
          applyPayloads.push(body)
          return Response.json({
            data: {
              entity: 'clients',
              created: 1,
              skipped: 1,
              disciplinesCreated: 0,
              changed: true,
              revision: 5,
            },
          })
        }
        throw new Error(`Unexpected request: ${url}`)
      })
    )

    render(
      <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    fireEvent.click(screen.getByRole('radio', { name: 'Clients' }))
    fireEvent.click(screen.getByTestId('csv-download-template'))
    expect(downloadTextFile).toHaveBeenCalledWith(
      'capacitylens-clients-template.csv',
      expect.stringContaining('name,colour'),
      'text/csv;charset=utf-8'
    )

    selectCsvFile('name,Notes\nDaily Planet,VIP\nWayne Enterprises,Existing', 'clients.csv')

    expect(await screen.findByTestId('csv-preview-summary')).toHaveTextContent(
      '1 to add · 1 skipped · 0 errors'
    )
    expect(screen.getByText('Ignored unrecognised columns: Notes')).toBeInTheDocument()
    const submit = screen.getByTestId('csv-import-submit')
    expect(submit).toBeEnabled()
    // Enter in the preview filter submits the form; only the button may import.
    const form = submit.closest('form')
    if (!form) throw new Error('The import dialog must be a form.')
    fireEvent.submit(form)
    expect(submit).toBeEnabled()
    fireEvent.click(submit)

    await waitFor(() => expect(applyPayloads).toHaveLength(1))
    expect(applyPayloads[0]).toMatchObject({ entity: 'clients', baseRevision: 4 })
    expect(useStore.getState().notice?.message).toBe('Added 1 record (1 skipped).')
  })

  it('blocks submit when preview reports row errors and refuses oversized files client-side', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : String(input)
        if (url.endsWith(`/api/v1/companies/${companyId}/csv-imports/preview`)) {
          return Response.json({
            data: {
              entity: 'people',
              baseRevision: 4,
              totalRows: 1,
              counts: { create: 0, skip: 0, error: 1, disciplines: 0 },
              ignoredHeaders: [],
              rows: [
                {
                  rowNumber: 2,
                  label: '=CMD()',
                  outcome: 'error',
                  reason: 'Column "name" looks like a spreadsheet formula.',
                },
              ],
            },
          })
        }
        throw new Error(`Unexpected request: ${url}`)
      })
    )

    render(
      <PermissionContext.Provider value={permissionValue('admin', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    selectCsvFile('a'.repeat(CSV_MAX_BYTES + 10), 'huge.csv')
    expect(await screen.findByTestId('csv-import-error')).toHaveTextContent('512 KiB')

    selectCsvFile('name\n=CMD()', 'bad.csv')
    expect(await screen.findByTestId('csv-preview-summary')).toHaveTextContent(
      '0 to add · 0 skipped · 1 errors'
    )
    expect(screen.getByTestId('csv-import-submit')).toBeDisabled()
  })

  it('stops checking an earlier file when an oversized one replaces it', async () => {
    const preview = createDeferred<Response>()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => preview.promise)
    )
    render(
      <PermissionContext.Provider value={permissionValue('admin', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    selectCsvFile('name\nEdward Nygma')
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByText('Checking file…')).toBeInTheDocument()

    selectCsvFile('a'.repeat(CSV_MAX_BYTES + 10), 'huge.csv')

    expect(await screen.findByTestId('csv-import-error')).toHaveTextContent('512 KiB')
    expect(screen.queryByText('Checking file…')).not.toBeInTheDocument()
  })

  it('paginates preview tables larger than 25 rows', async () => {
    const rows = Array.from({ length: 30 }, (_, index) => ({
      rowNumber: index + 2,
      label: `Client ${index + 1}`,
      outcome: 'create' as const,
      reason: null,
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          data: {
            entity: 'clients',
            baseRevision: 2,
            totalRows: 30,
            counts: { create: 30, skip: 0, error: 0, disciplines: 0 },
            ignoredHeaders: [],
            rows,
          },
        })
      )
    )

    render(
      <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    fireEvent.click(screen.getByRole('radio', { name: 'Clients' }))
    selectCsvFile('name\nClient 1', 'many.csv')

    expect(await screen.findByText('Client 1')).toBeInTheDocument()
    expect(screen.queryByText('Client 26')).not.toBeInTheDocument()
    expect(screen.getByTestId('list-pagination')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    expect(screen.getByText('Client 26')).toBeInTheDocument()
  })

  it('filters rows by the result shown and explains hidden disciplines', async () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      rowNumber: index + 2,
      label: `Person ${index + 1}`,
      outcome: index === 0 ? ('create' as const) : ('skip' as const),
      reason: index === 0 ? null : 'Duplicate name in this file.',
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          data: {
            entity: 'people',
            baseRevision: 2,
            totalRows: rows.length,
            counts: { create: 1, skip: 11, error: 0, disciplines: 1 },
            ignoredHeaders: [],
            rows,
          },
        })
      )
    )

    render(
      <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    selectCsvFile('name,discipline\nPerson 1,Design')
    expect(await screen.findByTestId('csv-preview-summary')).toHaveTextContent(
      '1 new discipline will also be created. If disciplines are hidden, turn on “Use disciplines” in Settings to see them.'
    )

    const filter = screen.getByLabelText('Filter preview rows')
    fireEvent.change(filter, { target: { value: 'Add' } })
    expect(screen.getByText('Person 1')).toBeInTheDocument()
    expect(screen.queryByText('Person 2')).not.toBeInTheDocument()

    // The internal outcome name is not on screen, so it matches nothing.
    fireEvent.change(filter, { target: { value: 'create' } })
    expect(screen.queryByText('Person 1')).not.toBeInTheDocument()
  })

  it('shows the inline columns & format guide before upload, updates per entity and collapses on preview', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          data: {
            entity: 'projects',
            baseRevision: 3,
            totalRows: 1,
            counts: { create: 1, skip: 0, error: 0, disciplines: 0 },
            ignoredHeaders: [],
            rows: [{ rowNumber: 2, label: 'Gotham Portal', outcome: 'create', reason: null }],
          },
        })
      )
    )

    render(
      <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    expect(screen.getByTestId('csv-format-guide-body')).toBeInTheDocument()
    expect(screen.getByText('working_days')).toBeInTheDocument()
    expect(screen.queryByText('working_hours_per_day')).not.toBeInTheDocument()
    expect(screen.getByTestId('csv-entity-hint')).toHaveTextContent('new discipline names')

    fireEvent.click(screen.getByRole('radio', { name: 'Projects' }))
    expect(screen.getByTestId('csv-entity-hint')).toHaveTextContent('Import clients first')
    expect(screen.getByText('client')).toBeInTheDocument()

    selectCsvFile('name,client\nGotham Portal,Wayne Enterprises', 'projects.csv')
    expect(await screen.findByTestId('csv-preview-summary')).toHaveTextContent(
      '1 to add · 0 skipped · 0 errors'
    )
    // Collapses automatically once the preview table renders, and can be re-opened on click.
    expect(screen.queryByTestId('csv-format-guide-body')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('csv-format-guide-toggle'))
    expect(screen.getByTestId('csv-format-guide-body')).toBeInTheDocument()
  })

  it('sorts row errors to page 1 ahead of valid rows and supports filtering errors only', async () => {
    const rows = [
      ...Array.from({ length: 28 }, (_, index) => ({
        rowNumber: index + 2,
        label: `Valid Client ${index + 1}`,
        outcome: 'create' as const,
        reason: null,
      })),
      {
        rowNumber: 30,
        label: '=BAD()',
        outcome: 'error' as const,
        reason: 'Column "name" looks like a spreadsheet formula.',
      },
    ]
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          data: {
            entity: 'clients',
            baseRevision: 2,
            totalRows: rows.length,
            counts: { create: 28, skip: 0, error: 1, disciplines: 0 },
            ignoredHeaders: [],
            rows,
          },
        })
      )
    )

    render(
      <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    fireEvent.click(screen.getByRole('radio', { name: 'Clients' }))
    selectCsvFile('name\nValid Client 1\n=BAD()', 'clients.csv')

    // Error on row 30 appears immediately on page 1 instead of hidden on page 2.
    expect(await screen.findByText('=BAD()')).toBeInTheDocument()
    expect(screen.getByText('Valid Client 1')).toBeInTheDocument()

    // Clicking "Errors only (1)" narrows the table to just the broken row.
    fireEvent.click(screen.getByTestId('csv-preview-errors-only'))
    expect(screen.getByText('=BAD()')).toBeInTheDocument()
    expect(screen.queryByText('Valid Client 1')).not.toBeInTheDocument()

    // Clicking again restores all rows.
    fireEvent.click(screen.getByTestId('csv-preview-errors-only'))
    expect(screen.getByText('Valid Client 1')).toBeInTheDocument()
  })

  it('uploads .xlsx workbooks via multipart FormData and rejects legacy, password-protected and binary files client-side', async () => {
    const multipartRequests: Array<{ url: string; body: FormData }> = []
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input)
      if (init?.body instanceof FormData) {
        multipartRequests.push({ url, body: init.body })
      }
      if (url.endsWith(`/api/v1/companies/${companyId}/csv-imports/preview`)) {
        return Response.json({
          data: {
            entity: 'people',
            baseRevision: 6,
            totalRows: 1,
            counts: { create: 1, skip: 0, error: 0, disciplines: 0 },
            ignoredHeaders: [],
            rows: [{ rowNumber: 2, label: 'Kara Zor-El', outcome: 'create', reason: null }],
          },
        })
      }
      if (url.endsWith(`/api/v1/companies/${companyId}/csv-imports`)) {
        return Response.json({
          data: {
            entity: 'people',
            created: 1,
            skipped: 0,
            disciplinesCreated: 0,
            changed: true,
            revision: 7,
          },
        })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchSpy)

    render(
      <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByTestId('import-csv'))
    const input = screen.getByTestId('csv-import-input')

    // Legacy .xls and password-protected .xlsx files share the OLE2 signature, and neither is sent.
    const ole2File = new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1])], 'team.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    Object.defineProperty(input, 'files', { value: [ole2File], configurable: true })
    fireEvent.change(input)
    expect(await screen.findByTestId('csv-import-error')).toHaveTextContent(
      'This is a legacy Excel (.xls) or password-protected workbook. Save it without a password'
    )
    expect(fetchSpy).not.toHaveBeenCalled()

    // Binary file containing a NUL byte is rejected client-side without calling fetch.
    const binFile = new File([new Uint8Array([0x61, 0x00, 0x62])], 'corrupt.csv', {
      type: 'text/csv',
    })
    Object.defineProperty(input, 'files', { value: [binFile], configurable: true })
    fireEvent.change(input)
    expect(await screen.findByTestId('csv-import-error')).toHaveTextContent(
      'binary or not valid UTF-8'
    )
    expect(fetchSpy).not.toHaveBeenCalled()

    // Modern .xlsx (ZIP PK\x03\x04) previews and commits via multipart FormData.
    const xlsxFile = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])], 'team.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    Object.defineProperty(input, 'files', { value: [xlsxFile], configurable: true })
    fireEvent.change(input)

    expect(await screen.findByTestId('csv-preview-summary')).toHaveTextContent(
      '1 to add · 0 skipped · 0 errors'
    )
    expect(multipartRequests).toHaveLength(1)
    expect(multipartRequests[0]?.body.get('entity')).toBe('people')
    expect(multipartRequests[0]?.body.get('file')).toBeInstanceOf(File)

    fireEvent.click(screen.getByTestId('csv-import-submit'))
    await waitFor(() => expect(multipartRequests).toHaveLength(2))
    expect(multipartRequests[1]?.body.get('entity')).toBe('people')
    expect(multipartRequests[1]?.body.get('baseRevision')).toBe('6')
    expect(multipartRequests[1]?.body.get('file')).toBeInstanceOf(File)
    await waitFor(() => expect(useStore.getState().notice?.message).toBe('Added 1 record.'))
  })
})
