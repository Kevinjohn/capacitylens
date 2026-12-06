import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readRequestTarget } from '@/test/fetchRequests'
import { takeInvitationLink } from './authEntryRoute'
import { SignedInInvitationGate } from './SignedInInvitationGate'

const TOKEN = 'clark-invite-fixture'

afterEach(() => {
  window.history.replaceState({}, '', '/')
  localStorage.clear()
  vi.unstubAllGlobals()
})

/** Opens the link as the router does: the fragment is taken out of the address bar at once. */
function openInvitationLink(previewStatus: number) {
  window.history.replaceState({}, '', `/invitation#token=${TOKEN}`)
  takeInvitationLink()
  const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { method, path } = readRequestTarget(input, init)
    if (method === 'DELETE') return new Response(null, { status: 204 })
    expect(path).toBe('/api/v1/invitations/preview')
    return previewStatus === 200
      ? Response.json({ data: { email: 'clark.kent@wayne.example', role: 'editor' } })
      : Response.json({ errors: [{ code: 'E_INVALID_TOKEN' }] }, { status: previewStatus })
  })
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}

describe('SignedInInvitationGate', () => {
  it('signs out and reloads the same invitation link after the router took its fragment', async () => {
    openInvitationLink(200)
    expect(window.location.hash).toBe('')
    let reloadedAt: string | undefined
    const reload = vi.fn(() => {
      reloadedAt = `${window.location.pathname}${window.location.hash}`
    })
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={reload} />)
    expect(screen.getByText('Signed in as bruce@wayne.example.')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(reloadedAt).toBe(`/invitation#token=${TOKEN}`)
  })

  it('offers only the way back to the app for a link already used or expired', async () => {
    openInvitationLink(404)
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={vi.fn()} />)
    expect(
      await screen.findByRole('heading', { name: "This invitation can't be used" })
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument()
    const appLink = screen.getByRole('link', { name: 'Go to CapacityLens' })
    expect(appLink).toHaveAttribute('href', '/')
    expect(appLink.closest('button')).toBeNull()
  })

  it('replaces the invitation when another link opens in the same tab', async () => {
    const fetchSpy = openInvitationLink(200)
    let reloadedAt: string | undefined
    const reload = vi.fn(() => {
      reloadedAt = `${window.location.pathname}${window.location.hash}`
    })
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={reload} />)
    await screen.findByRole('button', { name: 'Sign out' })
    act(() => {
      window.history.replaceState({}, '', '/invitation#token=diana-invite-fixture')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(window.location.hash).toBe('')
    // The second link is checked on its own, then sign-out reopens it rather than the first.
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2))
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(reloadedAt).toBe('/invitation#token=diana-invite-fixture')
  })

  it('reloads the newer link when it opens while sign-out on the first is in flight', async () => {
    const fetchSpy = openInvitationLink(200)
    let finishSignOut: (response: Response) => void = () => {}
    const preview = fetchSpy.getMockImplementation()
    if (!preview) throw new Error('openInvitationLink installs the fetch fake')
    fetchSpy.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      readRequestTarget(input, init).method === 'DELETE'
        ? new Promise<Response>((resolve) => {
            finishSignOut = resolve
          })
        : preview(input, init)
    )
    let reloadedAt: string | undefined
    const reload = vi.fn(() => {
      reloadedAt = `${window.location.pathname}${window.location.hash}`
    })
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={reload} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() =>
      expect(
        fetchSpy.mock.calls.some(
          ([input, init]) => readRequestTarget(input, init).method === 'DELETE'
        )
      ).toBe(true)
    )
    act(() => {
      window.history.replaceState({}, '', '/invitation#token=diana-invite-fixture')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await act(async () => {
      finishSignOut(new Response(null, { status: 204 }))
    })
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(reloadedAt).toBe('/invitation#token=diana-invite-fixture')
  })

  it('reloads no invitation when the newer link in flight carried no token', async () => {
    const fetchSpy = openInvitationLink(200)
    let finishSignOut: (response: Response) => void = () => {}
    const preview = fetchSpy.getMockImplementation()
    if (!preview) throw new Error('openInvitationLink installs the fetch fake')
    fetchSpy.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      readRequestTarget(input, init).method === 'DELETE'
        ? new Promise<Response>((resolve) => {
            finishSignOut = resolve
          })
        : preview(input, init)
    )
    let reloadedAt: string | undefined
    const reload = vi.fn(() => {
      reloadedAt = `${window.location.pathname}${window.location.hash}`
    })
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={reload} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    act(() => {
      window.history.replaceState({}, '', '/invitation#not-a-token')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(
      await screen.findByRole('heading', { name: "This invitation can't be used" })
    ).toBeInTheDocument()
    await act(async () => {
      finishSignOut(new Response(null, { status: 204 }))
    })
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(reloadedAt).toBe('/invitation')
  })

  it('still offers sign-out when the invitation cannot be checked', async () => {
    openInvitationLink(503)
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={vi.fn()} />)
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})
