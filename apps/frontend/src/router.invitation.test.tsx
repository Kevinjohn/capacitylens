import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RouterProvider } from 'react-router'

vi.mock('./components/invitations/InviteAccept', () => ({
  InviteAccept: ({ token }: { token: string | undefined }) => <p>invitation {token}</p>,
}))

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
  vi.resetModules()
})

describe('invitation route', () => {
  it('opens the newest link the signed-in screen took, not the one the page loaded with', async () => {
    window.history.replaceState({}, '', '/invitation#token=first-invite')
    const { router } = await import('./router')
    const { takeInvitationLink } = await import('./auth/authEntryRoute')
    // Signed in, the gate takes a second link opened in the same tab; the session then ends elsewhere.
    window.history.replaceState({}, '', '/invitation#token=second-invite')
    takeInvitationLink()

    render(<RouterProvider router={router} />)
    expect(await screen.findByText('invitation second-invite')).toBeInTheDocument()
  })

  it('opens a link taken by the signed-in screen even when the page loaded without a fragment', async () => {
    window.history.replaceState({}, '', '/invitation')
    const { router } = await import('./router')
    const { takeInvitationLink } = await import('./auth/authEntryRoute')
    window.history.replaceState({}, '', '/invitation#token=second-invite')
    takeInvitationLink()

    render(<RouterProvider router={router} />)
    expect(await screen.findByText('invitation second-invite')).toBeInTheDocument()
  })

  it('keeps the active invitation when the route remounts on /invitation', async () => {
    window.history.replaceState({}, '', '/invitation#token=first-invite')
    const { router } = await import('./router')

    const { unmount } = render(<RouterProvider router={router} />)
    expect(await screen.findByText('invitation first-invite')).toBeInTheDocument()
    unmount()

    render(<RouterProvider router={router} />)
    expect(await screen.findByText('invitation first-invite')).toBeInTheDocument()
  })
})
