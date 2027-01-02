import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { grantFor } from '@/test/permissionGrants'
import { useStore } from '@/store/useStore'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { CompanyAuditLog } from './CompanyAuditLog'
import { TeamAccessView } from './TeamAccessView'

const page = (items: unknown[], nextCursor: string | null = null) =>
  Response.json({ data: { items, nextCursor } })

const roleChange = {
  recordedAt: '2026-03-04T15:00:00.000Z',
  action: 'member.role_changed',
  actorName: 'Sam Patel',
  targetName: 'Alex Kim',
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('CompanyAuditLog', () => {
  it('describes company and planning actions without attributing them to individual bookings', async () => {
    const descriptions = {
      'company.initialized': 'Created the company',
      'company.language.update': 'Updated the company language',
      'company.anonymise': 'Anonymised data',
      'company.demo_capture': 'Prepared company data for a demo',
      'company.example_data': 'Added example data',
      'import.csv_applied': 'Imported company data',
      'import.applied': 'Imported company data',
      'allocation.create': 'Created an allocation',
      'allocation.duplicate': 'Created an allocation',
      'allocation.create_group': 'Created repeating allocations',
      'allocation.update': 'Updated allocations',
      'allocation.reassign': 'Updated allocations',
      'allocation.delete': 'Deleted an allocation',
      'allocation.delete_group': 'Deleted allocations',
      'allocation.restore_group': 'Restored allocations',
      'time_off.create': 'Added time off',
      'time_off.repeat': 'Added time off',
      'time_off.update': 'Updated time off',
      'time_off.delete': 'Deleted time off',
      'time_off.delete_group': 'Deleted time off',
      'time_off.restore_group': 'Restored time off',
      'settings.update': 'Updated company settings',
      'catalogue.create': 'Added a client, project, phase, activity or discipline',
      'catalogue.archive': 'Archived a client, project or activity',
      'catalogue.restore': 'Restored a client, project or activity',
      'catalogue.update': 'Updated a client, project, phase, activity or discipline',
      'catalogue.delete': 'Deleted a phase or discipline',
      'resource.create': 'Added a resource',
      'resource.update': 'Updated a resource',
      'resource.archive': 'Archived a resource',
      'resource.restore': 'Restored a resource',
      'closure.create': 'Added a closure',
      'closure.update': 'Updated a closure',
      'closure.delete': 'Deleted a closure',
    }
    const items = Object.keys(descriptions).map((action) => ({
      ...roleChange,
      action,
      targetName: null,
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => page(items))
    )
    render(<CompanyAuditLog companyId="acme" />)
    const rows = await screen.findAllByRole('row')
    expect(rows.slice(1).map((row) => row.lastElementChild?.textContent)).toEqual(
      Object.values(descriptions)
    )
  })

  it('names the affected member only when the server could resolve them', async () => {
    const actions = [
      [
        'member.status_changed',
        'Changed Alex Kim’s access status',
        'Changed a member’s access status',
      ],
      [
        'member.sessions.revoke',
        'Signed Alex Kim out everywhere',
        'Signed a member out everywhere',
      ],
      [
        'ownership.transferred',
        'Transferred company ownership to Alex Kim',
        'Transferred company ownership',
      ],
      ['invitation.accepted', 'Alex Kim joined the company', 'A member joined the company'],
      ['member_resource.linked', 'Linked Alex Kim to a resource', 'Linked a member to a resource'],
      [
        'member_resource.unlinked',
        'Unlinked Alex Kim from a resource',
        'Unlinked a member from a resource',
      ],
    ] as const
    const items = actions.flatMap(([action]) => [
      { ...roleChange, action },
      { ...roleChange, action, targetName: null },
    ])
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => page(items))
    )
    render(<CompanyAuditLog companyId="acme" />)
    const rows = await screen.findAllByRole('row')
    expect(rows.slice(1).map((row) => row.lastElementChild?.textContent)).toEqual(
      actions.flatMap(([, named, neutral]) => [named, neutral])
    )
  })

  it('loads one page on mount and appends older activity once', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost')
      return url.searchParams.has('cursor')
        ? page([{ ...roleChange, recordedAt: '2026-03-03T15:00:00.000Z' }])
        : page([roleChange], 'cursor-2')
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<CompanyAuditLog companyId="acme" />)
    expect(await screen.findByText('Changed Alex Kim’s role')).toBeInTheDocument()
    expect(screen.getByText('Sam Patel')).toBeInTheDocument()
    expect(screen.getByText('Company activity is retained for 365 days.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load older activity' }))

    await waitFor(() => expect(screen.getAllByText('Changed Alex Kim’s role')).toHaveLength(2))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const olderCall = fetchMock.mock.calls.at(1)
    if (!olderCall) throw new Error('Expected the older activity request')
    const olderInput = olderCall[0]
    const olderUrl = new URL(
      olderInput instanceof Request ? olderInput.url : String(olderInput),
      'http://localhost'
    )
    expect(olderUrl.searchParams.get('cursor')).toBe('cursor-2')
  })

  it('offers a retry instead of an empty history after a failed first request', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Network unavailable'))
      .mockResolvedValueOnce(page([roleChange]))
    vi.stubGlobal('fetch', fetchMock)
    render(<CompanyAuditLog companyId="acme" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load company activity.')
    expect(screen.queryByText('No company activity has been recorded.')).not.toBeInTheDocument()
    const retry = screen.getByRole('button', { name: 'Try again' })
    retry.focus()
    fireEvent.click(retry)
    expect(await screen.findByText('Changed Alex Kim’s role')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Changed Alex Kim’s role/ })).toHaveFocus()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('keeps current rows after an older page fails and retries the same cursor', async () => {
    let olderAttempts = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost')
      if (!url.searchParams.has('cursor')) return page([roleChange], 'cursor-2')
      olderAttempts += 1
      return olderAttempts === 1
        ? Response.json({ errors: [{ message: 'Unavailable' }] }, { status: 503 })
        : page([{ ...roleChange, recordedAt: '2026-03-03T15:00:00.000Z' }])
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<CompanyAuditLog companyId="acme" />)
    expect(await screen.findByText('Changed Alex Kim’s role')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load older activity' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load company activity.')
    expect(screen.getAllByText('Changed Alex Kim’s role')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() => expect(screen.getAllByText('Changed Alex Kim’s role')).toHaveLength(2))
    expect(olderAttempts).toBe(2)
  })

  it('ignores a pending response when the company changes', async () => {
    let finishOld!: (response: Response) => void
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost')
      if (url.pathname.includes('/old-company/audit-events')) {
        return new Promise<Response>((resolve) => {
          finishOld = resolve
        })
      }
      if (url.pathname.includes('/new-company/audit-events')) {
        return Promise.resolve(page([{ ...roleChange, targetName: 'New Company Member' }]))
      }
      return Promise.resolve(Response.json({ errors: [{ code: 'FORBIDDEN' }] }, { status: 403 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    useStore.setState({ activeCompanyId: 'old-company' })
    const view = render(
      <AuthContext.Provider
        value={{ user: { id: 'owner-user' }, refreshAuth: async () => {}, signOut: async () => {} }}
      >
        <PermissionContext.Provider
          value={{ role: 'owner', status: 'resolved', grant: grantFor('owner') }}
        >
          <TeamAccessView />
        </PermissionContext.Provider>
      </AuthContext.Provider>
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Audit log' }))
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter((call) =>
          (call[0] instanceof Request ? call[0].url : String(call[0])).includes(
            '/old-company/audit-events'
          )
        )
      ).toHaveLength(1)
    )
    await act(async () => {
      useStore.setState({ activeCompanyId: 'new-company' })
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Audit log' }))
    expect(await screen.findByText('Changed New Company Member’s role')).toBeInTheDocument()
    await act(async () => {
      finishOld(page([{ ...roleChange, targetName: 'Old Company Member' }]))
    })

    expect(screen.queryByText('Changed Old Company Member’s role')).not.toBeInTheDocument()
    expect(screen.getByText('Changed New Company Member’s role')).toBeInTheDocument()
    view.unmount()
    useStore.setState({ activeCompanyId: null })
  })

  it('keeps unavailable names neutral', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => page([{ ...roleChange, actorName: null, targetName: null }]))
    )
    render(<CompanyAuditLog companyId="acme" />)
    expect(await screen.findByText('Former or unavailable member')).toBeInTheDocument()
    expect(screen.getByText('Changed a member’s role')).toBeInTheDocument()
  })

  it('shows an empty state when there is no company activity', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => page([]))
    )
    render(<CompanyAuditLog companyId="acme" />)
    expect(await screen.findByText('No company activity has been recorded.')).toBeInTheDocument()
  })

  it('clears rows when access is refused while loading an older page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(page([roleChange], 'cursor-2'))
      .mockResolvedValueOnce(
        Response.json({ errors: [{ code: 'FORBIDDEN', message: 'Forbidden' }] }, { status: 403 })
      )
    vi.stubGlobal('fetch', fetchMock)

    render(<CompanyAuditLog companyId="acme" />)
    expect(await screen.findByText('Changed Alex Kim’s role')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load older activity' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your access to company activity changed.'
    )
    expect(screen.queryByText('Changed Alex Kim’s role')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load older activity' })).not.toBeInTheDocument()
  })
})
