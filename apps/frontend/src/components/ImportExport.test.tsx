import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import { PermissionContext } from '@/auth/permissionContext'
import { useStore } from '@/store/useStore'
import { loadPlanningData, resetStoreWithCompany } from '@/test/fixtures'
import { companyExport, seedTestCompanies } from '@/test/companyExport'
import { ImportExport } from './ImportExport'
import { permissionValue } from '@/test/permissionGrants'
import { reloadPage } from '@/lib/reloadPage'

vi.mock('@/lib/reloadPage', () => ({ reloadPage: vi.fn() }))

const originalPlanning = {
  refreshPlanning: useStore.getState().refreshPlanning,
  planningReadyForReplacement: useStore.getState().planningReadyForReplacement,
  suspendPlanningIntents: useStore.getState().suspendPlanningIntents,
}

const companyId = 'a-studio'
const digestFor = (baseRevision: number) => baseRevision.toString(16).padStart(64, '0')

function previewReply(baseRevision: number) {
  const data = companyExport(companyId).data
  return Response.json({
    data: {
      baseRevision,
      documentDigest: digestFor(baseRevision),
      imported: 5,
      changed: true,
      companyName: 'Wayne Enterprises',
      counts: Object.fromEntries(SCOPED_KEYS.map((key) => [key, data[key].length])),
    },
  })
}

function selectFile(contents: string) {
  const input = screen.getByTestId('import-input')
  Object.defineProperty(input, 'files', {
    value: [new File([contents], 'transfer.json', { type: 'application/json' })],
    configurable: true,
  })
  fireEvent.change(input)
}

beforeEach(async () => {
  vi.mocked(reloadPage).mockClear()
  await resetStoreWithCompany(companyId)
  loadPlanningData(seedTestCompanies())
})

afterEach(() => {
  useStore.setState(originalPlanning)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ImportExport', () => {
  it('hides JSON import for non-owners and hides CSV import for viewers while keeping export available', () => {
    const { rerender } = render(
      <PermissionContext.Provider value={permissionValue('admin', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )
    expect(screen.queryByTestId('import-input')).not.toBeInTheDocument()
    expect(screen.getByTestId('import-csv')).toBeInTheDocument()

    rerender(
      <PermissionContext.Provider value={permissionValue('viewer', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )
    expect(screen.queryByTestId('import-input')).not.toBeInTheDocument()
    expect(screen.queryByTestId('import-csv')).not.toBeInTheDocument()
    expect(screen.getByTestId('export-data')).toBeInTheDocument()
  })

  it('previews, requires password confirmation, and submits a company import for the owner', async () => {
    const applyCalls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : String(input)
        if (url.endsWith('/api/v1/import/preview')) return previewReply(7)
        if (url.endsWith('/api/v1/auth/password-confirmation')) {
          return Response.json({ data: { confirmationId: 'proof-7' } })
        }
        if (url.endsWith('/api/v1/import')) {
          applyCalls.push(url)
          return Response.json({ data: { revision: 8, imported: 5, changed: true } })
        }
        throw new Error(`Unexpected request: ${url}`)
      })
    )
    useStore.setState({
      refreshPlanning: async () => true,
      planningReadyForReplacement: () => true,
      suspendPlanningIntents: () => () => {},
    })

    render(
      <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    )

    selectFile(JSON.stringify(companyExport(companyId)))
    fireEvent.click(await screen.findByRole('button', { name: 'Replace data' }))
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'current-password' } })
    fireEvent.click(screen.getByTestId('password-confirmation-submit'))

    await waitFor(() => expect(applyCalls).toHaveLength(1))
  })
})
