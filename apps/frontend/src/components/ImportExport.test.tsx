import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { seed } from '@capacitylens/shared/data/seed'
import { SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import { PermissionContext } from '@/auth/permissionContext'
import { useStore } from '@/store/useStore'
import { loadPlanningData, resetStoreWithCompany } from '@/test/fixtures'
import { companyExport } from '@/test/companyExport'
import { ImportExport } from './ImportExport'
import { useServerImport } from './import-export/useServerImport'
import { permissionValue } from '@/test/permissionGrants'
import { readFetchRequest } from '@/test/fetchRequests'
import { reloadPage } from '@/lib/reloadPage'
import { AppEntryGate } from './AppEntryGate'

vi.mock('@/lib/reloadPage', () => ({ reloadPage: vi.fn() }))

const refreshOverride = vi.hoisted(() => ({ result: { kind: 'reloaded' } as { kind: string } }))
const planningProbe = vi.hoisted(() => ({ releases: 0, suspends: 0 }))
const originalPlanning = {
  refreshPlanning: useStore.getState().refreshPlanning,
  planningReadyForReplacement: useStore.getState().planningReadyForReplacement,
  suspendPlanningIntents: useStore.getState().suspendPlanningIntents,
}

const companyId = 'a-studio'

function document() {
  return companyExport(companyId)
}

function importInput(confirmationId: string) {
  return { companyId, document: document(), baseRevision: 1, confirmationId }
}

/** A digest the server would send with the preview for this revision, distinct per revision. */
const digestFor = (baseRevision: number) => baseRevision.toString(16).padStart(64, '0')

/** A preview reply as the server sends it for {@link document}. */
function previewReply(baseRevision: number) {
  const data = document().data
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

function ImportToolsGate() {
  const hasActiveCompany = useStore((state) => state.activeCompanyId !== null)
  const ambiguousCompanyDirectory = useStore((state) => state.companySummariesAmbiguous)
  return (
    <AppEntryGate
      hydrated
      hasActiveCompany={hasActiveCompany}
      ambiguousCompanyDirectory={ambiguousCompanyDirectory}
      allowWithoutActiveCompany={false}
    >
      <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
        <ImportExport />
      </PermissionContext.Provider>
    </AppEntryGate>
  )
}

function showCompanyAccessRecovery() {
  act(() => {
    const store = useStore.getState()
    store.setCompanySummaries({ list: store.companySummaries, ambiguous: true })
  })
  expect(screen.getByTestId('company-access-recovery')).toBeInTheDocument()
  expect(screen.queryByTestId('settings-data-tools')).toBeNull()
}

function renderTools(refreshPlanning = async () => refreshOverride.result.kind === 'reloaded') {
  useStore.setState({
    refreshPlanning,
    planningReadyForReplacement: () => true,
    suspendPlanningIntents: () => {
      planningProbe.suspends += 1
      return () => {
        planningProbe.releases += 1
      }
    },
  })
  return render(<ImportToolsGate />)
}

function selectFile(contents: string) {
  const input = screen.getByTestId('import-input')
  Object.defineProperty(input, 'files', {
    value: [new File([contents], 'transfer.json', { type: 'application/json' })],
    configurable: true,
  })
  fireEvent.change(input)
}

async function previewFile(file: unknown) {
  selectFile(JSON.stringify(file))
  await screen.findByRole('button', { name: 'Replace data' })
}

async function submitServerImport(
  applyResponse: Response,
  refreshPlanning?: () => Promise<boolean>
): Promise<void> {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input)
      if (url.endsWith('/api/v1/import/preview')) {
        return previewReply(7)
      }
      if (url.endsWith('/api/v1/auth/password-confirmation')) {
        return Response.json({ data: { confirmationId: 'proof-7' } })
      }
      if (url.endsWith('/api/v1/import')) return applyResponse
      throw new Error(`Unexpected request: ${url}`)
    })
  )
  renderTools(refreshPlanning)
  await previewFile(document())
  fireEvent.click(screen.getByRole('button', { name: 'Replace data' }))
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'current-password' } })
  fireEvent.click(screen.getByTestId('password-confirmation-submit'))
  await waitFor(() => expect(planningProbe.suspends).toBe(1))
}

beforeEach(async () => {
  vi.mocked(reloadPage).mockClear()
  refreshOverride.result = { kind: 'reloaded' }
  planningProbe.suspends = 0
  planningProbe.releases = 0
  await resetStoreWithCompany(companyId)
  loadPlanningData(seed())
  sessionStorage.clear()
  window.history.replaceState(null, '', '/settings')
})

afterEach(() => {
  useStore.setState(originalPlanning)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('beta import and export', () => {
  it('dispatches one replacement when confirmation is pressed twice before a response', async () => {
    let finish!: (response: Response) => void
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve
        })
    )
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useServerImport(false))
    let first!: Promise<unknown>
    let second!: Promise<unknown>

    act(() => {
      first = result.current(importInput('proof-1'))
      second = result.current(importInput('proof-1'))
    })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    finish(Response.json({ errors: [{ message: 'Import refused.' }] }, { status: 403 }))
    await Promise.all([first, second])
  })

  it('does not dispatch an ordinary import from an unsettled recovery-readable context', async () => {
    useStore.setState((state) => ({
      planning: {
        ...state.planning,
        phase: { kind: 'failed', error: new Error('Read failed'), lastWrite: null },
        revision: null,
      },
    }))
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useServerImport(false))

    await result.current(importInput('proof-1'))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(useStore.getState().notice?.tone).toBe('error')
    const releaseRecovery = useStore.getState().suspendPlanningIntents()
    if (!releaseRecovery) {
      throw new Error('The selected context was not available for access recovery.')
    }
    releaseRecovery()
  })

  it.each([false, true])(
    'does not recover an old import into a successor context (return to A: %s)',
    async (returnToA) => {
      let finish!: (response: Response) => void
      const fetchMock = vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve
          })
      )
      vi.stubGlobal('fetch', fetchMock)
      const first = renderHook(() => useServerImport(false))
      const second = renderHook(() => useServerImport(false))
      const oldOperation = first.result.current(importInput('proof-old'))
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
      await second.result.current(importInput('proof-second'))
      expect(fetchMock).toHaveBeenCalledOnce()

      useStore.getState().setActiveCompany('a-loft')
      await useStore.getState().refreshPlanning()
      if (returnToA) {
        useStore.getState().setActiveCompany(companyId)
        await useStore.getState().refreshPlanning()
      }
      const successorRelease = useStore.getState().suspendPlanningIntents()
      if (!successorRelease) throw new Error('The successor planning context was not ready.')
      const successorNotice = useStore.getState().notice
      const refresh = vi.fn(async () => true)
      useStore.setState({ refreshPlanning: refresh })

      finish(Response.json({ errors: [{ message: 'Outcome unavailable' }] }, { status: 503 }))
      await oldOperation
      expect(refresh).not.toHaveBeenCalled()
      expect(useStore.getState().notice).toBe(successorNotice)
      expect(useStore.getState().planningReadyForReplacement()).toBe(false)
      successorRelease()
    }
  )

  it("saves the server's export document unchanged", async () => {
    let downloaded: Blob | undefined
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    // A subclass keeps URL constructible for the API client while the download hooks are faked.
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = vi.fn((blob: Blob) => {
          downloaded = blob
          return 'blob:transfer'
        })
        static revokeObjectURL = vi.fn()
      }
    )
    const body = '{"exported":true}'
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input)
      expect(url).toMatch(new RegExp(`/api/v1/companies/${companyId}/export$`))
      return new Response(body)
    })
    vi.stubGlobal('fetch', fetchMock)
    renderTools()
    fireEvent.click(screen.getByTestId('export-data'))
    await waitFor(() => expect(downloaded).toBeDefined())
    if (!downloaded) throw new Error('The export was not downloaded.')
    expect(await downloaded.text()).toBe(body)
    expect(useStore.getState().notice).toBeNull()
    expect(download).toHaveBeenCalledOnce()
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('reports a refused export and saves nothing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ errors: [{ message: 'Export refused.' }] }, { status: 403 })
      )
    )
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderTools()
    fireEvent.click(screen.getByTestId('export-data'))
    await waitFor(() => expect(useStore.getState().notice?.message).toBe('Export refused.'))
    expect(useStore.getState().notice?.tone).toBe('error')
    expect(download).not.toHaveBeenCalled()
  })

  it('refuses a file that is not JSON without asking the server', async () => {
    const before = structuredClone(useStore.getState().data)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderTools()
    selectFile('{ "format":')
    await waitFor(() =>
      expect(useStore.getState().notice?.message).toMatch(/not valid CapacityLens JSON/)
    )
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useStore.getState().data).toEqual(before)
  })

  it("shows the server's reason for refusing a document in the preview dialog", async () => {
    const before = structuredClone(useStore.getState().data)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { errors: [{ message: 'format: is not a beta-native CapacityLens export' }] },
          { status: 400 }
        )
      )
    )
    renderTools()
    selectFile('{ "hello": "world" }')
    const alert = await screen.findByRole('alert')
    expect(screen.getByRole('dialog')).toContainElement(alert)
    expect(alert).toHaveTextContent('format: is not a beta-native CapacityLens export')
    expect(screen.queryByRole('button', { name: 'Replace data' })).toBeNull()
    expect(useStore.getState().data).toEqual(before)
  })

  it('binds server preview, password proof and apply to one document and revision', async () => {
    const incoming = document()
    const requests: Array<{ url: string; body: Record<string, unknown> }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = await readFetchRequest(input, init)
        const path = request.path
        const body = (request.body === null ? {} : JSON.parse(request.body)) as Record<
          string,
          unknown
        >
        requests.push({ url: path, body })
        if (path.endsWith('/api/v1/import/preview')) {
          return previewReply(7)
        }
        if (path.endsWith('/api/v1/auth/password-confirmation')) {
          return Response.json({ data: { confirmationId: 'proof-7' } })
        }
        if (path.endsWith('/api/v1/import')) {
          return Response.json({ data: { imported: 5, changed: true, revision: 8 } })
        }
        throw new Error(`Unexpected request: ${path}`)
      })
    )
    renderTools()
    await previewFile(incoming)
    fireEvent.click(screen.getByRole('button', { name: 'Replace data' }))
    expect(requests.map((request) => request.url)).toEqual(['/api/v1/import/preview'])
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'current-password' } })
    fireEvent.click(screen.getByTestId('password-confirmation-submit'))
    await waitFor(() =>
      expect(requests.map((request) => request.url)).toEqual([
        '/api/v1/import/preview',
        '/api/v1/auth/password-confirmation',
        '/api/v1/import',
      ])
    )
    expect(requests[1]?.body).toMatchObject({
      action: 'import',
      companyId,
    })
    expect(requests[1]?.body.intent).toEqual({ baseRevision: 7, documentDigest: digestFor(7) })
    expect(requests[2]?.body).toMatchObject({
      companyId,
      baseRevision: 7,
      confirmationId: 'proof-7',
    })
    expect(requests[2]?.body.document).toEqual(incoming)
  })

  it('asks once in the preview, then for the password, and returns to the preview on Cancel', async () => {
    const requests: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { path } = await readFetchRequest(input, init)
        requests.push(path)
        if (path.endsWith('/api/v1/import/preview')) return previewReply(7)
        throw new Error(`Unexpected request: ${path}`)
      })
    )
    renderTools()
    await previewFile(document())
    const preview = screen.getByRole('dialog', { name: 'Import data?' })
    expect(preview).toHaveTextContent(/Import transfer\.json — this replaces this company’s data/)
    expect(preview).toHaveTextContent('No data has changed.')
    expect(screen.queryByRole('alertdialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Replace data' }))
    // Count hidden dialogs too: an open dialog hides whatever is beneath it from the role tree.
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1)
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Import data?', hidden: true })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('button', { name: 'Replace data' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(requests).toEqual(['/api/v1/import/preview'])
  })

  it.each([false, true])(
    'requires a fresh preview for a file selected during password confirmation (company switch: %s)',
    async (switchCompany) => {
      let finishPreview!: (response: Response) => void
      const secondPreview = new Promise<Response>((resolve) => {
        finishPreview = resolve
      })
      const requests: unknown[] = []
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { path, body } = await readFetchRequest(input, init)
        if (!path.endsWith('/api/v1/import/preview')) throw new Error(`Unexpected request: ${path}`)
        requests.push(JSON.parse(body ?? 'null'))
        return requests.length === 1 ? previewReply(7) : secondPreview
      })
      vi.stubGlobal('fetch', fetchMock)
      renderTools()
      await previewFile(document())
      fireEvent.click(screen.getByRole('button', { name: 'Replace data' }))
      expect(screen.getByLabelText('Password')).toBeInTheDocument()

      if (switchCompany) act(() => useStore.getState().setActiveCompany('a-loft'))
      selectFile(JSON.stringify(companyExport(switchCompany ? 'a-loft' : companyId)))
      expect(await screen.findByRole('dialog', { name: 'Import data?' })).toBeVisible()
      await waitFor(() => expect(requests).toHaveLength(2))
      expect(requests[1]).toMatchObject({ companyId: switchCompany ? 'a-loft' : companyId })
      expect(screen.queryByRole('button', { name: 'Replace data' })).toBeNull()
      expect(screen.queryByLabelText('Password')).toBeNull()
      finishPreview(previewReply(12))
      expect(await screen.findByRole('button', { name: 'Replace data' })).toBeVisible()
    }
  )

  it.each([403, 409])('releases planning intents after a refused %i import', async (status) => {
    await submitServerImport(
      Response.json({ errors: [{ message: 'Import refused.' }] }, { status })
    )
    await waitFor(() => expect(planningProbe.releases).toBe(1))
    expect(useStore.getState().notice).toMatchObject({ tone: 'error', message: 'Import refused.' })
  })

  it('reloads the authoritative set after an uncertain import response', async () => {
    await submitServerImport(
      Response.json({ errors: [{ message: 'Unknown outcome.' }] }, { status: 503 })
    )
    await waitFor(() => expect(planningProbe.releases).toBe(1))
    expect(useStore.getState().notice?.tone).toBe('warning')
  })

  it('keeps intents suspended and requires reload when a committed import refresh fails', async () => {
    refreshOverride.result = { kind: 'failed' }
    await submitServerImport(Response.json({ data: { imported: 5, changed: true, revision: 8 } }))
    await screen.findByTestId('import-reload-required')
    expect(planningProbe.releases).toBe(0)
    expect(useStore.getState().notice?.tone).toBe('error')
    expect(useStore.getState().dirtyForm).toBe(true)

    act(() => useStore.getState().setActiveCompany('a-loft'))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByTestId('import-reload-required')).toBeVisible()
    expect(useStore.getState().dirtyForm).toBe(true)
    expect(reloadPage).not.toHaveBeenCalled()

    showCompanyAccessRecovery()
    expect(reloadPage).toHaveBeenCalledOnce()
  })

  it.each([false, true])(
    'settles a canonical read that ends after the entry gate removes Settings (read succeeded: %s)',
    async (refreshed) => {
      let finishRead!: (value: boolean) => void
      const refresh = new Promise<boolean>((resolve) => {
        finishRead = resolve
      })
      const refreshPlanning = vi.fn(() => refresh)
      await submitServerImport(
        Response.json({ errors: [{ message: 'Unknown outcome.' }] }, { status: 503 }),
        refreshPlanning
      )
      await waitFor(() => expect(refreshPlanning).toHaveBeenCalledOnce())

      showCompanyAccessRecovery()
      expect(reloadPage).not.toHaveBeenCalled()

      await act(async () => finishRead(refreshed))
      expect(planningProbe.releases).toBe(refreshed ? 1 : 0)
      expect(reloadPage).toHaveBeenCalledTimes(refreshed ? 0 : 1)
    }
  )

  it("ignores a cancelled file's late preview before confirming a newer selection", async () => {
    const first = document()
    const second = document()
    const secondCompany = second.data.companies[0]
    if (!secondCompany) throw new Error('The second import fixture has no company.')
    secondCompany.name = 'Wayne Enterprises replacement'
    const previews: Array<(response: Response) => void> = []
    const requests: Array<{ url: string; body: Record<string, unknown> }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = await readFetchRequest(input, init)
        const path = request.path
        const body = (request.body === null ? {} : JSON.parse(request.body)) as Record<
          string,
          unknown
        >
        requests.push({ url: path, body })
        if (path.endsWith('/api/v1/import/preview')) {
          return new Promise<Response>((resolve) => previews.push(resolve))
        }
        if (path.endsWith('/api/v1/auth/password-confirmation')) {
          return Response.json({ data: { confirmationId: 'proof-b' } })
        }
        if (path.endsWith('/api/v1/import')) {
          return Response.json({ data: { imported: 5, changed: true, revision: 23 } })
        }
        throw new Error(`Unexpected request: ${path}`)
      })
    )
    renderTools()
    selectFile(JSON.stringify(first))
    await waitFor(() => expect(previews).toHaveLength(1))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    selectFile(JSON.stringify(second))
    await waitFor(() => expect(previews).toHaveLength(2))
    previews[0]?.(previewReply(11))
    // Let the stale reply settle completely before checking it was ignored.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(screen.queryByRole('button', { name: 'Replace data' })).toBeNull()
    previews[1]?.(previewReply(22))
    await screen.findByRole('button', { name: 'Replace data' })
    fireEvent.click(screen.getByRole('button', { name: 'Replace data' }))
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'current-password' } })
    fireEvent.click(screen.getByTestId('password-confirmation-submit'))
    await waitFor(() =>
      expect(requests.some((request) => request.url.endsWith('/api/v1/import'))).toBe(true)
    )
    const proof = requests.find((request) =>
      request.url.endsWith('/api/v1/auth/password-confirmation')
    )
    expect(proof?.body.intent).toEqual({ baseRevision: 22, documentDigest: digestFor(22) })
    const apply = requests.find((request) => request.url.endsWith('/api/v1/import'))
    expect(apply?.body).toMatchObject({ baseRevision: 22, confirmationId: 'proof-b' })
    expect(apply?.body.document).toEqual(second)
  })

  it.each(['admin', 'editor', 'viewer'] as const)(
    'hides server import from a %s while keeping export',
    (role) => {
      render(
        <PermissionContext.Provider value={permissionValue(role, 'resolved')}>
          <ImportExport />
        </PermissionContext.Provider>
      )
      expect(screen.queryByTestId('import-input')).toBeNull()
      expect(screen.getByTestId('export-data')).toBeInTheDocument()
    }
  )
})
