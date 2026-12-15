import { useState } from 'react'
import type { ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TeamInvitation } from '@/account/teamAccessTypes'
import { useMemberInvites } from './useMemberInvites'

function renderInvites(email: string) {
  const fail = vi.fn()
  const setNotice = vi.fn()
  const reloadInvites = vi.fn(async () => {})
  const reconcileUnknownMutation = vi.fn(async () => {})
  const queryClient = new QueryClient()
  const { result } = renderHook(
    () => {
      const [inviteDialogOpen, setInviteDialogOpen] = useState(true)
      return { ...useMemberInvites(() => setInviteDialogOpen(false)), inviteDialogOpen }
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    }
  )
  act(() => result.current.setInvitationPreauthorizedEmail(email))
  const actions = () =>
    result.current.createActions({
      clear: vi.fn(),
      requestCompanyId: () => 'company-1',
      isActiveCompany: () => true,
      withMemberAction: async (body) => body('company-1'),
      fail,
      setNotice,
      reloadInvites,
      reconcileUnknownMutation,
    })
  const submit = () => actions().submitInvite()
  const revoke = (id: string) => actions().revokeInvite(id)
  const resend = (invitation: TeamInvitation) => actions().resendInvite(invitation)
  const dialogOpen = () => result.current.inviteDialogOpen
  const issuedInviteLink = () => result.current.issuedInviteLink
  const clearIssuedInviteLink = () => result.current.clearIssuedInviteLink()
  return {
    queryClient,
    fail,
    setNotice,
    reloadInvites,
    reconcileUnknownMutation,
    submit,
    revoke,
    resend,
    dialogOpen,
    issuedInviteLink,
    clearIssuedInviteLink,
  }
}

const INVITATION: TeamInvitation = {
  id: 'inv-1',
  preauthEmail: 'diana@example.com',
  role: 'editor',
  expiresAt: '2026-01-01T00:00:00.000Z',
  createdAt: '2025-12-25T00:00:00.000Z',
}

describe('useMemberInvites', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('refuses an invitation without an address', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { fail, submit, dialogOpen } = renderInvites('  ')

    await act(async () => submit())

    expect(fail).toHaveBeenCalledWith('invite', "Enter the invitee's email address.")
    expect(fetchMock).not.toHaveBeenCalled()
    expect(dialogOpen()).toBe(true)
  })

  it.each([
    [true, 'Invitation emailed to diana@example.com', undefined],
    [
      false,
      'The invitation was saved, but the email could not be sent. Use Resend to try again.',
      'warning',
    ],
  ])('says whether the invitation was emailed (%s)', async (emailed, notice, tone) => {
    const bodies: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const raw =
          typeof init?.body === 'string'
            ? init.body
            : input instanceof Request
              ? await input.clone().text()
              : '{}'
        bodies.push(JSON.parse(raw))
        return Response.json(
          { data: emailed ? { ...INVITATION, emailed: true } : { emailed: false } },
          { status: emailed ? 201 : 202 }
        )
      })
    )
    const { setNotice, submit, dialogOpen } = renderInvites(' diana@example.com ')

    await act(async () => submit())

    expect(bodies).toEqual([{ companyId: 'company-1', role: 'editor', email: 'diana@example.com' }])
    expect(setNotice).toHaveBeenCalledWith(notice, ...(tone ? [tone] : []))
    expect(dialogOpen()).toBe(false)
  })

  it('stores the one-time copyable invite link when mail is unconfigured on create and resend', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          {
            data: {
              ...INVITATION,
              emailed: false,
              inviteUrl: 'https://capacitylens.example/invitation#token=first',
            },
          },
          { status: 201 }
        )
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            ...INVITATION,
            emailed: false,
            inviteUrl: 'https://capacitylens.example/invitation#token=second',
          },
        })
      )
    vi.stubGlobal('fetch', fetchMock)

    const {
      queryClient,
      setNotice,
      submit,
      resend,
      dialogOpen,
      issuedInviteLink,
      clearIssuedInviteLink,
    } = renderInvites('diana@example.com')

    await act(async () => submit())
    expect(dialogOpen()).toBe(false)
    expect(issuedInviteLink()).toEqual({
      id: 1,
      email: 'diana@example.com',
      url: 'https://capacitylens.example/invitation#token=first',
    })
    expect(setNotice).toHaveBeenCalledWith('Invitation link ready for diana@example.com.')
    expect(
      JSON.stringify(
        queryClient
          .getMutationCache()
          .getAll()
          .map((entry) => entry.state.data)
      )
    ).not.toContain('token=first')

    act(() => clearIssuedInviteLink())
    expect(issuedInviteLink()).toBeNull()

    await act(async () => resend(INVITATION))
    expect(issuedInviteLink()).toEqual({
      id: 2,
      email: 'diana@example.com',
      url: 'https://capacitylens.example/invitation#token=second',
    })
    expect(setNotice).toHaveBeenCalledWith('A new invitation link is ready for diana@example.com.')
    expect(
      JSON.stringify(
        queryClient
          .getMutationCache()
          .getAll()
          .map((entry) => entry.state.data)
      )
    ).not.toContain('token=second')

    act(() => clearIssuedInviteLink())
    expect(issuedInviteLink()).toBeNull()
    expect(
      JSON.stringify(
        queryClient
          .getMutationCache()
          .getAll()
          .map((entry) => entry.state.data)
      )
    ).not.toContain('https://capacitylens.example/invitation')
  })

  it('surfaces a dedicated warning when link capture fails and reconciles ambiguous resend errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ data: { emailed: false, linkUnavailable: true } }, { status: 202 })
        )
        .mockResolvedValueOnce(
          Response.json({ errors: [{ message: 'Unavailable' }] }, { status: 503 })
        )
    )

    const { setNotice, reloadInvites, reconcileUnknownMutation, submit, resend, issuedInviteLink } =
      renderInvites('diana@example.com')
    await act(async () => submit())
    expect(issuedInviteLink()).toBeNull()
    expect(setNotice).toHaveBeenCalledWith(
      'Invitation saved, but the one-time link could not be displayed. Use Resend to generate a new link.',
      'warning'
    )

    await act(async () => resend(INVITATION))
    expect(reconcileUnknownMutation).toHaveBeenCalledOnce()
    expect(reloadInvites).toHaveBeenCalledTimes(2)
  })

  it('rereads every page of the list after a confirmed create, resend and revoke', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ data: { ...INVITATION, emailed: true } }, { status: 201 })
        )
        .mockResolvedValueOnce(Response.json({ data: { ...INVITATION, emailed: true } }))
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
    )

    const { reloadInvites, submit, resend, revoke } = renderInvites('diana@example.com')
    await act(async () => submit())
    expect(reloadInvites).toHaveBeenCalledTimes(1)
    await act(async () => resend(INVITATION))
    expect(reloadInvites).toHaveBeenCalledTimes(2)
    await act(async () => revoke(INVITATION.id))
    expect(reloadInvites).toHaveBeenCalledTimes(3)
  })

  it('rereads the list as well as the directory when a change has an unknown outcome', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(
          Response.json({ errors: [{ message: 'Unavailable' }] }, { status: 503 })
        )
    )
    const { reloadInvites, reconcileUnknownMutation, submit, revoke } =
      renderInvites('diana@example.com')
    await act(async () => submit())
    await act(async () => revoke('inv-1'))
    expect(reconcileUnknownMutation).toHaveBeenCalledTimes(2)
    expect(reloadInvites).toHaveBeenCalledTimes(2)
  })

  it('says the address already has a pending invitation and reloads the list', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { errors: [{ code: 'E_ACCOUNT_KIT_INVITATION_PENDING', message: 'Pending' }] },
          { status: 409 }
        )
      )
    )
    const { fail, setNotice, reloadInvites, reconcileUnknownMutation, submit, dialogOpen } =
      renderInvites('diana@example.com')

    await act(async () => submit())

    expect(fail).toHaveBeenCalledWith(
      'invite',
      'diana@example.com already has a pending invitation. Use Resend under Invitations to send a new link.'
    )
    expect(reloadInvites).toHaveBeenCalledOnce()
    expect(reconcileUnknownMutation).not.toHaveBeenCalled()
    expect(setNotice).not.toHaveBeenCalled()
    expect(dialogOpen()).toBe(true)
  })

  it('keeps the dialog open when the invitation is refused or its outcome is unknown', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ errors: [{ message: 'Refused.' }] }, { status: 422 }))
      .mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetchMock)

    const refused = renderInvites('diana@example.com')
    await act(async () => refused.submit())
    expect(refused.fail).toHaveBeenCalledWith('invite', 'Refused.')
    expect(refused.dialogOpen()).toBe(true)

    const thrown = renderInvites('diana@example.com')
    await act(async () => thrown.submit())
    expect(thrown.reconcileUnknownMutation).toHaveBeenCalledOnce()
    expect(thrown.dialogOpen()).toBe(true)
  })

  it('rereads the list when a resend finds the invitation gone, and only then', async () => {
    const invitation: TeamInvitation = { ...INVITATION, id: '7' }
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ errors: [{ message: 'Invitation not found.' }] }, { status: 404 })
        )
        .mockResolvedValueOnce(
          Response.json({ errors: [{ message: 'Refused.' }] }, { status: 403 })
        )
    )

    const gone = renderInvites('')
    await act(async () => gone.resend(invitation))
    expect(gone.fail).toHaveBeenCalledWith(null, 'Invitation not found.')
    expect(gone.reloadInvites).toHaveBeenCalledOnce()

    const refused = renderInvites('')
    await act(async () => refused.resend(invitation))
    expect(refused.fail).toHaveBeenCalledWith(null, 'Refused.')
    expect(refused.reloadInvites).not.toHaveBeenCalled()
  })
})
