import { useState } from 'react'
import type { ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { TeamInvitation } from '@/account/teamAccessApi'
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
  const resend = (invitation: TeamInvitation) => actions().resendInvite(invitation)
  const dialogOpen = () => result.current.inviteDialogOpen
  return { fail, setNotice, reloadInvites, reconcileUnknownMutation, submit, resend, dialogOpen }
}

describe('useMemberInvites', () => {
  afterEach(() => vi.restoreAllMocks())

  it('refuses an invitation without an address', async () => {
    const createInvitation = vi.spyOn(teamAccessApi, 'createInvitation')
    const { fail, submit, dialogOpen } = renderInvites('  ')

    await act(async () => submit())

    expect(fail).toHaveBeenCalledWith('invite', "Enter the invitee's email address.")
    expect(createInvitation).not.toHaveBeenCalled()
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
    const createInvitation = vi
      .spyOn(teamAccessApi, 'createInvitation')
      .mockResolvedValue({ kind: 'ok', status: emailed ? 201 : 202, value: { emailed } })
    const { setNotice, submit, dialogOpen } = renderInvites(' diana@example.com ')

    await act(async () => submit())

    expect(createInvitation).toHaveBeenCalledWith(expect.any(Function), {
      companyId: 'company-1',
      role: 'editor',
      email: 'diana@example.com',
    })
    expect(setNotice).toHaveBeenCalledWith(notice, ...(tone ? [tone] : []))
    expect(dialogOpen()).toBe(false)
  })

  it('says the address already has a pending invitation and reloads the list', async () => {
    vi.spyOn(teamAccessApi, 'createInvitation').mockResolvedValue({
      kind: 'alreadyInvited',
      status: 409,
    })
    const { fail, setNotice, reloadInvites, reconcileUnknownMutation, submit, dialogOpen } =
      renderInvites('diana@example.com')

    await act(async () => submit())

    expect(fail).toHaveBeenCalledWith(
      'invite',
      'diana@example.com already has a pending invitation. Use Resend under Outstanding invites to send a new link.'
    )
    expect(reloadInvites).toHaveBeenCalledOnce()
    expect(reconcileUnknownMutation).not.toHaveBeenCalled()
    expect(setNotice).not.toHaveBeenCalled()
    expect(dialogOpen()).toBe(true)
  })

  it('keeps the dialog open when the invitation is refused or its outcome is unknown', async () => {
    const createInvitation = vi.spyOn(teamAccessApi, 'createInvitation')
    createInvitation.mockResolvedValueOnce({ kind: 'rejected', status: 422, message: 'Refused.' })
    const refused = renderInvites('diana@example.com')
    await act(async () => refused.submit())
    expect(refused.fail).toHaveBeenCalledWith('invite', 'Refused.')
    expect(refused.dialogOpen()).toBe(true)

    createInvitation.mockRejectedValueOnce(new Error('offline'))
    const thrown = renderInvites('diana@example.com')
    await act(async () => thrown.submit())
    expect(thrown.reconcileUnknownMutation).toHaveBeenCalledOnce()
    expect(thrown.dialogOpen()).toBe(true)
  })
  it('rereads the list when a resend finds the invitation gone, and only then', async () => {
    const invitation: TeamInvitation = {
      id: '7',
      preauthEmail: 'diana@example.com',
      role: 'editor',
      expiresAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2025-12-25T00:00:00.000Z',
    }
    const resendInvitation = vi.spyOn(teamAccessApi, 'resendInvitation')
    resendInvitation.mockResolvedValueOnce({
      kind: 'rejected',
      status: 404,
      message: 'Invitation not found.',
    })
    const gone = renderInvites('')
    await act(async () => gone.resend(invitation))
    expect(gone.fail).toHaveBeenCalledWith(null, 'Invitation not found.')
    expect(gone.reloadInvites).toHaveBeenCalledOnce()

    resendInvitation.mockResolvedValueOnce({ kind: 'rejected', status: 403, message: 'Refused.' })
    const refused = renderInvites('')
    await act(async () => refused.resend(invitation))
    expect(refused.fail).toHaveBeenCalledWith(null, 'Refused.')
    expect(refused.reloadInvites).not.toHaveBeenCalled()
  })
})
