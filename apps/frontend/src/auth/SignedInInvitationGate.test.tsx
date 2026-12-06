import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createDeferred } from '@/test/createDeferred'
import { readFetchRequest, readRequestTarget } from '@/test/fetchRequests'
import { clearInvitationToken, readInvitationToken, takeInvitationLink } from './authEntryRoute'
import { SignedInInvitationGate } from './SignedInInvitationGate'

const TOKEN = 'clark-invite-fixture'

afterEach(() => {
  clearInvitationToken()
  window.history.replaceState({}, '', '/')
  localStorage.clear()
  vi.unstubAllGlobals()
})

/** Opens the link as the router does: the fragment is taken out of the address bar at once. */
function openInvitationLink(
  previewStatus: number | ((token: string | undefined, call: number) => number),
  { onDelete }: { onDelete?: () => Promise<Response> } = {}
) {
  window.history.replaceState({}, '', `/invitation#token=${TOKEN}`)
  takeInvitationLink()
  const previewTokens: Array<string | undefined> = []
  const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { method, path } = readRequestTarget(input, init)
    if (method === 'DELETE') {
      return onDelete ? onDelete() : new Response(null, { status: 204 })
    }
    expect(path).toBe('/api/v1/invitations/preview')
    const { body } = await readFetchRequest(input, init)
    const token = body ? (JSON.parse(body) as { token?: string }).token : undefined
    previewTokens.push(token)
    const status =
      typeof previewStatus === 'function'
        ? previewStatus(token, previewTokens.length)
        : previewStatus
    return status === 200
      ? Response.json({ data: { email: 'clark.kent@wayne.example', role: 'editor' } })
      : Response.json({ errors: [{ code: 'E_INVALID_TOKEN' }] }, { status })
  })
  vi.stubGlobal('fetch', fetchSpy)
  return { fetchSpy, previewTokens }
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
    const { previewTokens } = openInvitationLink(200)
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
    await waitFor(() => expect(previewTokens).toEqual([TOKEN, 'diana-invite-fixture']))
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(reloadedAt).toBe('/invitation#token=diana-invite-fixture')
  })

  it('reloads the newer link when another link replaces the card during sign-out', async () => {
    const signOutReply = createDeferred<Response>()
    openInvitationLink(200, { onDelete: () => signOutReply.promise })
    let reloadedAt: string | undefined
    const reload = vi.fn(() => {
      reloadedAt = `${window.location.pathname}${window.location.hash}`
    })
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={reload} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))

    act(() => {
      window.history.replaceState({}, '', '/invitation#token=diana-invite-fixture')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(window.location.hash).toBe('')

    await act(async () => {
      signOutReply.resolve(new Response(null, { status: 204 }))
    })
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(reloadedAt).toBe('/invitation#token=diana-invite-fixture')
  })

  it('does not restore the old link when a tokenless fragment replaces the card during sign-out', async () => {
    const signOutReply = createDeferred<Response>()
    openInvitationLink(200, { onDelete: () => signOutReply.promise })
    let reloadedAt: string | undefined
    const reload = vi.fn(() => {
      reloadedAt = `${window.location.pathname}${window.location.hash}`
    })
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={reload} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))

    act(() => {
      window.history.replaceState({}, '', '/invitation#missing')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(
      screen.getByRole('heading', { name: "This invitation can't be used" })
    ).toBeInTheDocument()

    await act(async () => {
      signOutReply.resolve(new Response(null, { status: 204 }))
    })
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(reloadedAt).toBe('/invitation')
  })

  it('strips a fragment that arrived before mount before previewing it', async () => {
    let hashDuringPreview: string | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        hashDuringPreview = window.location.hash
        return Response.json({ data: { email: 'diana.prince@wayne.example', role: 'editor' } })
      })
    )
    window.history.replaceState({}, '', '/invitation#token=diana-invite-fixture')

    render(<SignedInInvitationGate email="bruce@wayne.example" reload={vi.fn()} />)
    await screen.findByRole('button', { name: 'Sign out' })
    expect(hashDuringPreview).toBe('')
    expect(window.location.hash).toBe('')
    expect(readInvitationToken()).toBe('diana-invite-fixture')
  })

  it('rechecks the invitation when the same link is opened again in the same tab', async () => {
    const { previewTokens } = openInvitationLink((_token, call) => (call === 1 ? 200 : 404))
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={vi.fn()} />)
    await screen.findByRole('button', { name: 'Sign out' })

    act(() => {
      window.history.replaceState({}, '', `/invitation#token=${TOKEN}`)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(window.location.hash).toBe('')
    expect(
      await screen.findByRole('heading', { name: "This invitation can't be used" })
    ).toBeInTheDocument()
    expect(previewTokens).toEqual([TOKEN, TOKEN])
  })

  it('still offers sign-out when the invitation cannot be checked', async () => {
    openInvitationLink(503)
    render(<SignedInInvitationGate email="bruce@wayne.example" reload={vi.fn()} />)
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('clears the retained token when unmounting after leaving /invitation', async () => {
    openInvitationLink(200)
    const { unmount } = render(
      <SignedInInvitationGate email="bruce@wayne.example" reload={vi.fn()} />
    )
    await screen.findByRole('button', { name: 'Sign out' })

    window.history.replaceState({}, '', '/')
    unmount()
    window.history.replaceState({}, '', '/invitation')
    expect(readInvitationToken()).toBeUndefined()
  })
})
