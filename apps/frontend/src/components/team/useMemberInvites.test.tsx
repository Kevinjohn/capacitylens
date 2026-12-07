import { useState } from 'react'
import type { ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { TeamInvitation, TeamSnapshot } from '@/account/teamAccessApi'
import { useMemberInvites } from './useMemberInvites'
import { makeTeamPageFields } from '@/test/teamPageFields'

function renderInvites(
  email: string,
  applyTeamPatch?: (updater: (current: TeamSnapshot) => TeamSnapshot) => boolean
) {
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
      ...(applyTeamPatch ? { applyTeamPatch } : {}),
      reconcileUnknownMutation,
    })
  const submit = () => actions().submitInvite()
  const revoke = (id: string) => actions().revokeInvite(id)
  const resend = (invitation: TeamInvitation) => actions().resendInvite(invitation)
  const dialogOpen = () => result.current.inviteDialogOpen
  return {
    fail,
    setNotice,
    reloadInvites,
    reconcileUnknownMutation,
    submit,
    revoke,
    resend,
    dialogOpen,
  }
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
    const invitation: TeamInvitation | null = emailed
      ? {
          id: 'inv-1',
          preauthEmail: 'diana@example.com',
          role: 'editor',
          expiresAt: '2026-01-01T00:00:00.000Z',
          createdAt: '2025-12-25T00:00:00.000Z',
        }
      : null
    const createInvitation = vi.spyOn(teamAccessApi, 'createInvitation').mockResolvedValue({
      kind: 'ok',
      status: emailed ? 201 : 202,
      value: { emailed, invitation },
    })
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

  it('patches the cached invitation list directly on confirmed create, resend and revoke without reloading', async () => {
    let snapshot: TeamSnapshot = {
      members: [],
      ...makeTeamPageFields([]),
      signInTrackingEnabled: false,
      resourceCandidates: [],
      invites: [],
      admissionRequests: [],
    }
    const applyTeamPatch = vi.fn((updater: (current: TeamSnapshot) => TeamSnapshot) => {
      snapshot = updater(snapshot)
      return true
    })
    const created: TeamInvitation = {
      id: 'inv-1',
      preauthEmail: 'diana@example.com',
      role: 'editor',
      expiresAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2025-12-25T00:00:00.000Z',
    }
    const resent: TeamInvitation = { ...created, expiresAt: '2026-01-08T00:00:00.000Z' }
    vi.spyOn(teamAccessApi, 'createInvitation').mockResolvedValueOnce({
      kind: 'ok',
      status: 201,
      value: { emailed: true, invitation: created },
    })
    vi.spyOn(teamAccessApi, 'resendInvitation').mockResolvedValueOnce({
      kind: 'ok',
      status: 200,
      value: { emailed: true, invitation: resent },
    })
    vi.spyOn(teamAccessApi, 'revokeInvitation').mockResolvedValueOnce({
      kind: 'ok',
      status: 204,
      value: true,
    })

    const { reloadInvites, submit, resend, revoke } = renderInvites(
      'diana@example.com',
      applyTeamPatch
    )
    await act(async () => submit())
    expect(snapshot.invites).toEqual([created])
    await act(async () => resend(created))
    expect(snapshot.invites).toEqual([resent])
    await act(async () => revoke(created.id))
    expect(snapshot.invites).toEqual([])
    expect(reloadInvites).not.toHaveBeenCalled()
  })

  it('drops the expired invitation the server replaced for the same address', async () => {
    const expired: TeamInvitation = {
      id: 'inv-old',
      preauthEmail: 'diana@example.com',
      role: 'viewer',
      expiresAt: '2025-12-01T00:00:00.000Z',
      createdAt: '2025-11-24T00:00:00.000Z',
    }
    const other: TeamInvitation = { ...expired, id: 'inv-other', preauthEmail: 'bruce@example.com' }
    let snapshot: TeamSnapshot = {
      members: [],
      ...makeTeamPageFields([]),
      signInTrackingEnabled: false,
      resourceCandidates: [],
      invites: [expired, other],
      admissionRequests: [],
    }
    const applyTeamPatch = vi.fn((updater: (current: TeamSnapshot) => TeamSnapshot) => {
      snapshot = updater(snapshot)
      return true
    })
    const created: TeamInvitation = {
      id: 'inv-new',
      preauthEmail: 'diana@example.com',
      role: 'editor',
      expiresAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2025-12-25T00:00:00.000Z',
    }
    vi.spyOn(teamAccessApi, 'createInvitation').mockResolvedValueOnce({
      kind: 'ok',
      status: 201,
      value: { emailed: true, invitation: created },
    })

    const { reloadInvites, submit } = renderInvites('diana@example.com', applyTeamPatch)
    await act(async () => submit())

    expect(snapshot.invites).toEqual([created, other])
    expect(reloadInvites).not.toHaveBeenCalled()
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
