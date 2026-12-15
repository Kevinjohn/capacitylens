import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/queryClient'
import type { RouteMutation } from '@/api/queryClient'
import { m } from '@/i18n'
import type { InvitationRole } from '@capacitylens/shared/account/types'
import { isAccountEmail } from '@capacitylens/shared/account/validation'
import { resolveRefusalMessage, teamAccessApi } from '@/account/teamAccessApi'
import type { TeamInvitation } from '@/account/teamAccessApi'
import type { FieldError } from '@/hooks/useFieldError'
import { resolveErrorMessage } from '@/lib/errorMessage'
import type { MemberOperationDependencies } from './MemberOperationDependencies'
import type { createMemberAccessReconciliation } from './createMemberAccessReconciliation'

interface MemberInviteDependencies extends MemberOperationDependencies {
  clear: FieldError['clear']
  /** Reads every page and search of the open invitations again. */
  reloadInvites: () => Promise<void>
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

/** One-time acceptance link returned when mail delivery is not configured. */
export interface IssuedInviteLink {
  /** Opaque client counter used as React key so the bearer URL never enters React fiber keys. */
  id: number
  email: string
  url: string
}

interface InviteMutationDependencies extends MemberInviteDependencies, InviteWrites {
  invitationPreauthorizedEmail: string
  inviteRole: InvitationRole
  setInvitationPreauthorizedEmail: Dispatch<SetStateAction<string>>
  presentIssuedInviteLink: (email: string, url: string) => void
  scrubInviteMutationCache: () => void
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
  reconcileUnknownMutation,
  invitationPreauthorizedEmail,
  inviteRole,
  setInvitationPreauthorizedEmail,
  presentIssuedInviteLink,
  scrubInviteMutationCache,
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
        scrubInviteMutationCache()
        if (!isActiveCompany(companyId)) return
        if (result.kind === 'alreadyInvited') {
          fail('invite', m.settings_invite_already_pending({ address: email }))
          void reloadInvites()
          return
        }
        if (result.kind === 'unknown') {
          void reloadInvites()
          await reconcileUnknownMutation(
            m.settings_members_unknown_invite_creation(),
            'invite-form'
          )
          return
        }
        if (result.kind === 'rejected') {
          fail(
            'invite',
            result.message ?? m.settings_members_err_create_invite({ status: result.status })
          )
          return
        }
        if (result.value.emailed) {
          setNotice(m.settings_invite_emailed({ address: email }))
        } else if (result.value.inviteUrl) {
          presentIssuedInviteLink(email, result.value.inviteUrl)
          setNotice(m.settings_invite_link_created({ address: email }))
        } else if (result.value.linkUnavailable) {
          setNotice(m.settings_invite_link_unavailable(), 'warning')
        } else {
          setNotice(m.settings_invite_not_emailed(), 'warning')
        }
        setInvitationPreauthorizedEmail('')
        clear()
        // Close on success only, so the notice and the new outstanding invite are both in view.
        closeInviteDialog()
        void reloadInvites()
      } catch (e) {
        scrubInviteMutationCache()
        if (!isActiveCompany(companyId)) return
        // Invitation creation may have committed despite a lost response, so reconcile before sending another.
        void reloadInvites()
        await reconcileUnknownMutation(
          resolveInviteMutationError(m.settings_members_unknown_invite_creation(), e),
          'invite-form'
        )
      }
    })
  }
}

type RevokeActionDependencies = Pick<
  InviteMutationDependencies,
  | 'withMemberAction'
  | 'isActiveCompany'
  | 'fail'
  | 'setNotice'
  | 'reloadInvites'
  | 'reconcileUnknownMutation'
  | 'revokeInvitation'
>

type ResendActionDependencies = Pick<
  InviteMutationDependencies,
  | 'withMemberAction'
  | 'isActiveCompany'
  | 'fail'
  | 'setNotice'
  | 'reloadInvites'
  | 'reconcileUnknownMutation'
  | 'resendInvitation'
  | 'presentIssuedInviteLink'
  | 'scrubInviteMutationCache'
>

function createRevokeInvite({
  withMemberAction,
  isActiveCompany,
  fail,
  setNotice,
  reloadInvites,
  reconcileUnknownMutation,
  revokeInvitation,
}: RevokeActionDependencies) {
  return (id: string) =>
    withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.revokeInvitation(revokeInvitation, companyId, id)
        if (!isActiveCompany(companyId)) return
        if (result.kind !== 'ok') {
          if (result.kind === 'unknown') {
            void reloadInvites()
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
        void reloadInvites()
      } catch (e) {
        if (!isActiveCompany(companyId)) return
        // A lost revocation response does not prove the invitation is still live; reconcile before retrying.
        void reloadInvites()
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
  reconcileUnknownMutation,
  resendInvitation,
  presentIssuedInviteLink,
  scrubInviteMutationCache,
}: ResendActionDependencies) {
  return (invitation: TeamInvitation) =>
    withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.resendInvitation(
          resendInvitation,
          companyId,
          invitation.id
        )
        scrubInviteMutationCache()
        if (!isActiveCompany(companyId)) return
        if (result.kind === 'unknown') {
          void reloadInvites()
          await reconcileUnknownMutation(m.settings_members_unknown_invite_resend())
          return
        }
        if (result.kind !== 'ok') {
          fail(null, resolveRefusalMessage(result, m.settings_invite_resend_failed()))
          // The invitation expired or was removed on the server, so the stale row is reread away.
          if (result.status === 404) void reloadInvites()
          return
        }
        if (result.value.emailed) {
          setNotice(m.settings_invite_resent({ email: invitation.preauthEmail }))
        } else if (result.value.inviteUrl) {
          presentIssuedInviteLink(invitation.preauthEmail, result.value.inviteUrl)
          setNotice(m.settings_invite_link_reissued({ email: invitation.preauthEmail }))
        } else if (result.value.linkUnavailable) {
          setNotice(m.settings_invite_link_unavailable(), 'warning')
        } else setNotice(m.settings_invite_not_emailed(), 'warning')
        void reloadInvites()
      } catch (e) {
        scrubInviteMutationCache()
        if (!isActiveCompany(companyId)) return
        // A lost resend response may have rotated the previous link on the server, so reconcile.
        void reloadInvites()
        await reconcileUnknownMutation(
          resolveInviteMutationError(m.settings_members_unknown_invite_resend(), e)
        )
      }
    })
}

function hasInviteUrlData(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || !('data' in value)) return false
  const payload = value.data
  return typeof payload === 'object' && payload !== null && 'inviteUrl' in payload
}

function purgeInviteBearerMutations(queryClient: ReturnType<typeof useQueryClient>) {
  const cache = queryClient.getMutationCache()
  for (const mutation of cache.getAll()) {
    if (mutation.state.status !== 'pending' && hasInviteUrlData(mutation.state.data)) {
      cache.remove(mutation)
    }
  }
}

/** Holds the invitation draft and binds its actions to the member directory. */
export function useMemberInvites(closeInviteDialog: () => void) {
  const queryClient = useQueryClient()
  const nextLinkId = useRef(0)
  const [inviteRole, setInviteRole] = useState<InvitationRole>('editor')
  const [invitationPreauthorizedEmail, setInvitationPreauthorizedEmail] = useState('')
  const [issuedInviteLink, setIssuedInviteLink] = useState<IssuedInviteLink | null>(null)
  const invitationCreation = useMutation({
    ...api.api.invitations.store.mutationOptions(),
    gcTime: 0,
  })
  const invitationRevocation = useMutation(api.api.invitations.destroy.mutationOptions())
  const invitationDelivery = useMutation({
    ...api.api.invitationDeliveries.store.mutationOptions(),
    gcTime: 0,
  })
  const { reset: resetCreation } = invitationCreation
  const { reset: resetDelivery } = invitationDelivery
  const scrubInviteMutationCache = useCallback(() => {
    resetCreation()
    resetDelivery()
    purgeInviteBearerMutations(queryClient)
  }, [queryClient, resetCreation, resetDelivery])
  const presentIssuedInviteLink = useCallback((email: string, url: string) => {
    nextLinkId.current += 1
    setIssuedInviteLink({ id: nextLinkId.current, email, url })
  }, [])
  const clearIssuedInviteLink = useCallback(() => {
    setIssuedInviteLink(null)
    scrubInviteMutationCache()
  }, [scrubInviteMutationCache])
  const resetInviteDraft = useCallback(() => {
    setInvitationPreauthorizedEmail('')
    setIssuedInviteLink(null)
    scrubInviteMutationCache()
  }, [scrubInviteMutationCache])
  useEffect(() => () => scrubInviteMutationCache(), [scrubInviteMutationCache])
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
      presentIssuedInviteLink,
      scrubInviteMutationCache,
      closeInviteDialog,
    }),
    revokeInvite: createRevokeInvite({ ...dependencies, ...writes }),
    resendInvite: createResendInvite({
      ...dependencies,
      ...writes,
      presentIssuedInviteLink,
      scrubInviteMutationCache,
    }),
  })
  return {
    inviteRole,
    setInviteRole,
    invitationPreauthorizedEmail,
    setInvitationPreauthorizedEmail,
    issuedInviteLink,
    clearIssuedInviteLink,
    resetInviteDraft,
    createActions,
  }
}
