import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { TeamMemberQueryProvider } from '@/components/team/TeamMemberQueryProvider'
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { AuthContext } from '@/auth/authContext'

import { resetStoreWithCompany, DEFAULT_COMPANY_ID, jsonResponse } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { MembersSection } from './MembersSection'
import { useTeamDirectory } from './useTeamDirectory'
import {
  fakeApiFetch,
  makeAuthValue,
  mockApi,
  makeRawMember,
  renderSection,
  waitForMemberRow,
} from '@/test/MembersSectionTestKit'
import { masqueradeGrantFor } from '@/test/permissionGrants'
import { makeTeamPageFields, withTeamPageFields } from '@/test/teamPageFields'

const companyTransitionMocks = vi.hoisted(() => ({
  startMasquerade: vi.fn(async () => true),
}))

vi.mock('@/auth/companyTransition', () => ({
  startMasquerade: companyTransitionMocks.startMasquerade,
}))

beforeEach(async () => {
  companyTransitionMocks.startMasquerade.mockClear()
  await resetStoreWithCompany()
})
afterEach(() => {
  useStore.setState({ masquerade: { kind: 'inactive' } })
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MembersSection — self-gate', () => {
  it('hides the previous company directory while the next company is authorizing', async () => {
    const nextCompanyId = 'acc_second'
    let resolveNextMembers: ((response: Response) => void) | undefined
    const fetchMock = fakeApiFetch(async (target, request): Promise<Response> => {
      const isRead = request.method === 'GET'
      if (target.endsWith(`/${DEFAULT_COMPANY_ID}/team`) && isRead) {
        return jsonResponse({
          data: withTeamPageFields({
            members: [
              makeRawMember({
                userId: 'first-owner',
                role: 'owner',
                email: 'first@example.test',
                isSelf: true,
              }),
            ],
            signInTrackingEnabled: false,
            resourceCandidates: [],
            invites: [],
            admissionRequests: [],
          }),
        })
      }
      if (target.endsWith(`/${nextCompanyId}/team`) && isRead) {
        return await new Promise<Response>((resolve) => {
          resolveNextMembers = resolve
        })
      }
      throw new Error(`Unexpected request: ${target}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    expect(await screen.findByText('first@example.test')).toBeInTheDocument()

    act(() => useStore.setState({ activeCompanyId: nextCompanyId }))
    expect(screen.queryByText('first@example.test')).not.toBeInTheDocument()
    // The client reaches fetch asynchronously, so wait for the held read to start.
    await waitFor(() => expect(resolveNextMembers).toBeDefined())

    await act(async () => {
      resolveNextMembers?.(
        jsonResponse({
          data: withTeamPageFields({
            members: [
              makeRawMember({
                userId: 'second-owner',
                role: 'owner',
                email: 'second@example.test',
                isSelf: true,
              }),
            ],
            signInTrackingEnabled: false,
            resourceCandidates: [],
            invites: [],
            admissionRequests: [],
          }),
        })
      )
    })
    expect(await screen.findByText('second@example.test')).toBeInTheDocument()
  })

  it('renders NOTHING when the members read returns 403 (viewer/editor)', async () => {
    vi.stubGlobal('fetch', mockApi({ status: 403 }))
    const { container } = renderSection()

    await waitFor(() =>
      expect(container.querySelector('[data-testid="members-section"]')).toBeNull()
    )
    expect(screen.queryByRole('heading', { name: 'Members' })).not.toBeInTheDocument()
  })

  it('renders nothing while auth state is still checking', () => {
    vi.stubGlobal('fetch', mockApi([]))
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider value={makeAuthValue({ user: null })}>
          <MemoryRouter>
            <TeamMemberQueryProvider>
              <MembersSection />
            </TeamMemberQueryProvider>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders an empty directory message without exposing an empty ARIA list', async () => {
    vi.stubGlobal('fetch', mockApi([]))
    renderSection()

    const section = await screen.findByTestId('members-section')
    expect(within(section).queryByTestId('member-row')).not.toBeInTheDocument()
    expect(within(section).queryByRole('list')).not.toBeInTheDocument()
  })

  it('reports a failed team read after a reload while keeping loaded members visible', async () => {
    let teamReads = 0
    vi.stubGlobal(
      'fetch',
      mockApi([{ userId: 'me', role: 'owner', isSelf: true }], {
        'GET /team': () => {
          teamReads += 1
          return teamReads === 1
            ? jsonResponse({
                data: {
                  signInTrackingEnabled: false,
                  members: [makeRawMember({ userId: 'me', role: 'owner', isSelf: true })],
                  ...makeTeamPageFields([
                    makeRawMember({ userId: 'me', role: 'owner', isSelf: true }),
                  ]),
                  resourceCandidates: [],
                  invites: [],
                  admissionRequests: [],
                },
              })
            : jsonResponse({}, 503)
        },
      })
    )
    const fail = vi.fn()
    const { result } = renderHook(
      () =>
        useTeamDirectory({
          enabled: true,
          activeCompanyId: DEFAULT_COMPANY_ID,
          fail,
        }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
        ),
      }
    )
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))

    act(() => {
      result.current.reload()
    })

    await waitFor(() => expect(fail).toHaveBeenCalledWith(null, 'Could not load members (503).'))
    expect(result.current.directory).toMatchObject({
      kind: 'error',
      content: { kind: 'authorized' },
    })
  })
})

describe('MembersSection — directory error retention', () => {
  it('does not request blocked member or invitation routes during an active masquerade', async () => {
    useStore.setState({
      masquerade: {
        kind: 'active',
        projection: 'warm',
        generation: 2,
        state: {
          companyId: DEFAULT_COMPANY_ID,
          targetUserId: 'target-user',
          targetName: 'Selina Kyle',
          effectiveRole: 'viewer',
          ...masqueradeGrantFor('viewer'),
          startedAt: '2026-09-01T10:00:00.000Z',
          expiresAt: '2999-09-01T10:15:00.000Z',
          token: 'session-token',
        },
      },
    })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const fail = vi.fn()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    renderHook(
      () =>
        useTeamDirectory({
          enabled: true,
          activeCompanyId: DEFAULT_COMPANY_ID,
          fail,
        }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={makeAuthValue()}>{children}</AuthContext.Provider>
          </QueryClientProvider>
        ),
      }
    )
    await act(async () => {})

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('masks a previously authorized directory immediately when its user changes', async () => {
    const members = [{ userId: 'me', role: 'owner', isSelf: true }] as const
    let memberReads = 0
    vi.stubGlobal(
      'fetch',
      fakeApiFetch(async (url) => {
        if (url.endsWith('/team')) {
          memberReads += 1
          if (memberReads > 1) return new Promise<Response>(() => {})
          return jsonResponse({
            data: {
              signInTrackingEnabled: false,
              members: members.map((member) => makeRawMember(member)),
              ...makeTeamPageFields(members.map((member) => makeRawMember(member))),
              resourceCandidates: [],
              invites: [],
              admissionRequests: [],
            },
          })
        }
        return new Response(null, { status: 204 })
      })
    )
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const fail = vi.fn()
    let userId = 'first-user'
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={makeAuthValue({ user: { id: userId } })}>
          {children}
        </AuthContext.Provider>
      </QueryClientProvider>
    )

    const { result, rerender } = renderHook(
      () =>
        useTeamDirectory({
          enabled: true,
          activeCompanyId: DEFAULT_COMPANY_ID,
          fail,
        }),
      { wrapper }
    )
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))

    userId = 'second-user'
    rerender()

    expect(result.current.directory.kind).toBe('loading')
  })

  it('clears the authorized directory snapshot when a same-company refresh loses access', async () => {
    const members = [{ userId: 'me', role: 'owner', isSelf: true }] as const
    let memberReads = 0
    vi.stubGlobal(
      'fetch',
      mockApi([...members], {
        'GET /team': () => {
          memberReads += 1
          return memberReads === 1
            ? jsonResponse({
                data: {
                  signInTrackingEnabled: false,
                  members: members.map((member) => makeRawMember(member)),
                  ...makeTeamPageFields(members.map((member) => makeRawMember(member))),
                  resourceCandidates: [],
                  invites: [],
                  admissionRequests: [],
                },
              })
            : jsonResponse({ errors: [{ message: 'Forbidden' }] }, 403)
        },
      })
    )
    const fail = vi.fn()

    const { result } = renderHook(
      () =>
        useTeamDirectory({
          enabled: true,
          activeCompanyId: DEFAULT_COMPANY_ID,
          fail,
        }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
        ),
      }
    )
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))

    act(() => {
      result.current.reload()
    })

    await waitFor(() => expect(result.current.directory.kind).toBe('error'))
    expect(result.current.directory).toMatchObject({
      kind: 'error',
      companyId: DEFAULT_COMPANY_ID,
      content: { kind: 'unavailable' },
    })
  })
})

describe('MembersSection — transient directory state', () => {
  it('retains the authorized directory snapshot across a transient same-company failure', async () => {
    const members = [{ userId: 'me', role: 'owner', isSelf: true }] as const
    let memberReads = 0
    vi.stubGlobal(
      'fetch',
      mockApi([...members], {
        'GET /team': () => {
          memberReads += 1
          return memberReads === 1
            ? jsonResponse({
                data: {
                  signInTrackingEnabled: false,
                  members: members.map((member) => makeRawMember(member)),
                  ...makeTeamPageFields(members.map((member) => makeRawMember(member))),
                  resourceCandidates: [],
                  invites: [],
                  admissionRequests: [],
                },
              })
            : jsonResponse({ errors: [{ message: 'Unavailable' }] }, 503)
        },
      })
    )
    const fail = vi.fn()

    const { result } = renderHook(
      () =>
        useTeamDirectory({
          enabled: true,
          activeCompanyId: DEFAULT_COMPANY_ID,
          fail,
        }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
        ),
      }
    )
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    const readyDirectory = result.current.directory
    if (readyDirectory.kind !== 'ready') {
      throw new Error('Expected an authorized directory fixture.')
    }

    act(() => {
      result.current.reload()
    })

    await waitFor(() => expect(result.current.directory.kind).toBe('error'))
    expect(result.current.directory).toMatchObject({
      kind: 'error',
      companyId: DEFAULT_COMPANY_ID,
      content: { kind: 'authorized', snapshot: readyDirectory.snapshot },
    })
  })

  it('follows the server-projected mayMasquerade flag directly instead of recomputing role rank', async () => {
    vi.stubGlobal(
      'fetch',
      mockApi([
        { userId: 'me', role: 'owner', isSelf: true },
        { userId: 'allowed', role: 'editor', mayMasquerade: true },
        { userId: 'blocked', role: 'editor', mayMasquerade: false },
      ])
    )
    renderSection({}, 'owner')
    const allowedRow = await waitForMemberRow(/allowed@x\.io/)
    const blockedRow = await waitForMemberRow(/blocked@x\.io/)

    expect(within(allowedRow).getByTestId('member-masquerade')).toBeInTheDocument()
    expect(within(blockedRow).queryByTestId('member-masquerade')).not.toBeInTheDocument()
  })
})
