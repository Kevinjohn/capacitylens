import { useCallback, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '@/api/queryClient'
import type { RouteMutation } from '@/api/queryClient'
import { m } from '@/i18n'
import type { InvitationRole } from '@capacitylens/shared/account/types'
import { isAccountEmail } from '@capacitylens/shared/account/validation'
import { resolveRefusalMessage, teamAccessApi } from '@/account/teamAccessApi'
import type { TeamInvitation, TeamSnapshot } from '@/account/teamAccessApi'
import type { FieldError } from '@/hooks/useFieldError'
import { resolveErrorMessage } from '@/lib/errorMessage'
import type { MemberOperationDependencies } from './MemberOperationDependencies'
import type { createMemberAccessReconciliation } from './createMemberAccessReconciliation'

interface MemberInviteDependencies extends MemberOperationDependencies {
  clear: FieldError['clear']
  reloadInvites: () => Promise<void>
  applyTeamPatch?: (updater: (current: TeamSnapshot) => TeamSnapshot) => boolean
  reconcileUnknownMutation: ReturnType<
    typeof createMemberAccessReconciliation
  >['reconcileUnknownMutation']
}

/** The generated invitation mutations, run through TanStack Query. */
interface InviteWrites {
  createInvitation: RouteMutation<'api.invitations.store'>
  revokeInvitation: RouteMutation<'api.invitations.destroy'>
  resendInvitation: RouteMutation<'api.invitation_deliveries.store'>
}

interface InviteMutationDependencies extends MemberInviteDependencies, InviteWrites {
  invitationPreauthorizedEmail: string
  inviteRole: InvitationRole
  setInvitationPreauthorizedEmail: Dispatch<SetStateAction<string>>
  closeInviteDialog: () => void
}

function resolveInviteMutationError(message: string, error: unknown) {
  return m.settings_members_error_detail({ message, error: resolveErrorMessage(error) })
}

function createSubmitInvite({
  clear,
  requestCompanyId,
  isActiveCompany,
  withMemberAction,
  fail,
  setNotice,
  reloadInvites,
  applyTeamPatch,
  reconcileUnknownMutation,
  invitationPreauthorizedEmail,
  inviteRole,
  setInvitationPreauthorizedEmail,
  closeInviteDialog,
  createInvitation,
}: InviteMutationDependencies) {
  return async () => {
    clear()
    requestCompanyId()
    const email = invitationPreauthorizedEmail.trim()
    if (!email) return fail('invite', m.settings_invite_email_required())
    if (!isAccountEmail(email)) return fail('invite', m.identity_err_email())
    await withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.createInvitation(createInvitation, {
          companyId,
          role: inviteRole,
          email,
        })
        if (!isActiveCompany(companyId)) return
        if (result.kind === 'alreadyInvited') {
          fail('invite', m.settings_invite_already_pending({ address: email }))
          void reloadInvites()
          return
        }
        if (result.kind === 'unknown') {
          await reconcileUnknownMutation(m.settings_members_unknown_invite_creation())
          return
        }
        if (result.kind === 'rejected') {
          fail(
            'invite',
            result.message ?? m.settings_members_err_create_invite({ status: result.status })
          )
          return
        }
        if (result.value.emailed) setNotice(m.settings_invite_emailed({ address: email }))
        else setNotice(m.settings_invite_not_emailed(), 'warning')
        setInvitationPreauthorizedEmail('')
        clear()
        // Close on success only, so the notice and the new outstanding invite are both in view.
        closeInviteDialog()
        const created = result.value.invitation
        // The server replaces an expired invitation for the same address, so drop it by address too.
        const patched =
          created !== null &&
          (applyTeamPatch?.((current) => ({
            ...current,
            invites: [
              created,
              ...current.invites.filter(
                (item) => item.id !== created.id && item.preauthEmail !== created.preauthEmail
              ),
            ],
          })) ??
            false)
        if (!patched) void reloadInvites()
      } catch (e) {
        if (!isActiveCompany(companyId)) return
        // Invitation creation may have committed despite a lost response, so reconcile before sending another.
        await reconcileUnknownMutation(
          resolveInviteMutationError(m.settings_members_unknown_invite_creation(), e)
        )
      }
    })
  }
}

type InviteActionDependencies = Pick<
  InviteMutationDependencies,
  | 'withMemberAction'
  | 'isActiveCompany'
  | 'fail'
  | 'setNotice'
  | 'reloadInvites'
  | 'applyTeamPatch'
  | 'reconcileUnknownMutation'
  | 'revokeInvitation'
  | 'resendInvitation'
>

function createRevokeInvite({
  withMemberAction,
  isActiveCompany,
  fail,
  setNotice,
  reloadInvites,
  applyTeamPatch,
  reconcileUnknownMutation,
  revokeInvitation,
}: InviteActionDependencies) {
  return (id: string) =>
    withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.revokeInvitation(revokeInvitation, companyId, id)
        if (!isActiveCompany(companyId)) return
        if (result.kind !== 'ok') {
          if (result.kind === 'unknown') {
            await reconcileUnknownMutation(m.settings_members_unknown_invite_revocation())
            return
          }
          fail(
            null,
            resolveRefusalMessage(
              result,
              m.settings_members_err_revoke_invite({ status: result.status })
            )
          )
          return
        }
        setNotice(m.settings_members_invite_revoked())
        const patched =
          applyTeamPatch?.((current) => ({
            ...current,
            invites: current.invites.filter((item) => item.id !== id),
          })) ?? false
        if (!patched) void reloadInvites()
      } catch (e) {
        if (!isActiveCompany(companyId)) return
        // A lost revocation response does not prove the invitation is still live; reconcile before retrying.
        await reconcileUnknownMutation(
          m.settings_members_error_detail({
            message: m.settings_members_unknown_invite_revocation(),
            error: resolveErrorMessage(e),
          })
        )
      }
    })
}

function createResendInvite({
  withMemberAction,
  isActiveCompany,
  fail,
  setNotice,
  reloadInvites,
  applyTeamPatch,
  resendInvitation,
}: InviteActionDependencies) {
  return (invitation: TeamInvitation) =>
    withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.resendInvitation(
          resendInvitation,
          companyId,
          invitation.id
        )
        if (!isActiveCompany(companyId)) return
        if (result.kind !== 'ok') {
          fail(null, resolveRefusalMessage(result, m.settings_invite_resend_failed()))
          // The invitation expired or was removed on the server, so the stale row is reread away.
          if (result.status === 404) void reloadInvites()
          return
        }
        if (result.value.emailed) {
          setNotice(m.settings_invite_resent({ email: invitation.preauthEmail }))
        } else setNotice(m.settings_invite_not_emailed(), 'warning')
        const refreshed = result.value.invitation
        const patched =
          refreshed !== null &&
          (applyTeamPatch?.((current) => ({
            ...current,
            invites: current.invites.map((item) => (item.id === invitation.id ? refreshed : item)),
          })) ??
            false)
        if (!patched) void reloadInvites()
      } catch (e) {
        if (!isActiveCompany(companyId)) return
        console.warn('Invitation resend failed', e)
        fail(null, resolveInviteMutationError(m.settings_invite_resend_failed(), e))
      }
    })
}

/** Holds the invitation draft and binds its actions to the member directory. */
export function useMemberInvites(closeInviteDialog: () => void) {
  const [inviteRole, setInviteRole] = useState<InvitationRole>('editor')
  const [invitationPreauthorizedEmail, setInvitationPreauthorizedEmail] = useState('')
  const resetInviteDraft = useCallback(() => setInvitationPreauthorizedEmail(''), [])
  const invitationCreation = useMutation(api.api.invitations.store.mutationOptions())
  const invitationRevocation = useMutation(api.api.invitations.destroy.mutationOptions())
  const invitationDelivery = useMutation(api.api.invitationDeliveries.store.mutationOptions())
  const writes: InviteWrites = {
    createInvitation: invitationCreation.mutateAsync,
    revokeInvitation: invitationRevocation.mutateAsync,
    resendInvitation: invitationDelivery.mutateAsync,
  }

  const createActions = (dependencies: MemberInviteDependencies) => ({
    submitInvite: createSubmitInvite({
      ...dependencies,
      ...writes,
      invitationPreauthorizedEmail,
      inviteRole,
      setInvitationPreauthorizedEmail,
      closeInviteDialog,
    }),
    revokeInvite: createRevokeInvite({ ...dependencies, ...writes }),
    resendInvite: createResendInvite({ ...dependencies, ...writes }),
  })
  return {
    inviteRole,
    setInviteRole,
    invitationPreauthorizedEmail,
    setInvitationPreauthorizedEmail,
    resetInviteDraft,
    createActions,
  }
}
