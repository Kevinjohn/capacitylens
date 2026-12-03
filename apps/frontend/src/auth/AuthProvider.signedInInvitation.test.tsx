import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { MasqueradeBootstrapStatus } from './masqueradeApi'
import { renderFreshProvider, makeBootstrapResponse } from '@/test/AuthProviderTestKit'
import { readRequestTarget } from '@/test/fetchRequests'

const authBootstrapMocks = vi.hoisted(() => ({
  masqueradeStatus: vi.fn<() => Promise<MasqueradeBootstrapStatus>>(async () => ({
    active: false,
    masqueradeToken: 'idle',
  })),
}))
vi.mock('./masqueradeApi', () => ({
  masqueradeApi: { status: authBootstrapMocks.masqueradeStatus },
}))

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Opens `/invitation#token=…` signed in, with reload and assign observable. */
function openInvitationSignedIn(gates: object = {}) {
  const reload = vi.fn()
  const assign = vi.fn()
  vi.stubGlobal('location', {
    ...window.location,
    pathname: '/invitation',
    hash: '#token=clark-invite-fixture',
    reload,
    assign,
  })
  const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (readRequestTarget(input, init).method === 'DELETE') {
      return new Response(null, { status: 204 })
    }
    return makeBootstrapResponse(200, {
      user: { id: 'u1', email: 'bruce@wayne.example' },
      ...gates,
    })
  })
  vi.stubGlobal('fetch', fetchSpy)
  return { reload, assign, fetchSpy }
}

describe('AuthProvider — signed in on an invitation link', () => {
  it.each([
    ['an admitted member', {}],
    ['a person waiting for admission', { admission: { admitted: false, requirements: {} } }],
    ['a person who must join the company', { membershipRequired: true }],
  ])('shows %s the sign-out notice instead of the app', async (_label, gates) => {
    openInvitationSignedIn(gates)
    const { AuthProvider } = await renderFreshProvider()
    render(
      <AuthProvider>
        <div>app-content</div>
      </AuthProvider>
    )
    const notice = await screen.findByTestId('signed-in-invitation')
    expect(notice).toHaveTextContent('Signed in as bruce@wayne.example.')
    expect(
      screen.getByRole('heading', { name: 'Sign out to accept this invitation' })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to CapacityLens' })).toHaveAttribute('href', '/')
    expect(screen.queryByText('app-content')).not.toBeInTheDocument()
    expect(screen.queryByTestId(/^access-/)).not.toBeInTheDocument()
  })

  it('signs out and reloads the same invitation URL rather than leaving it', async () => {
    const { reload, assign, fetchSpy } = openInvitationSignedIn()
    const { AuthProvider } = await renderFreshProvider()
    render(
      <AuthProvider>
        <div>app-content</div>
      </AuthProvider>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(
      fetchSpy.mock.calls.map(([input, init]) => readRequestTarget(input, init))
    ).toContainEqual({ method: 'DELETE', path: '/api/v1/auth/session' })
    expect(assign).not.toHaveBeenCalled()
    expect(window.location.pathname).toBe('/invitation')
    expect(window.location.hash).toBe('#token=clark-invite-fixture')
  })
})
