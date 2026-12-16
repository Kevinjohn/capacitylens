import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/queryClient'
import { readApiFailure } from '@/api/productHttpError'
import { m } from '@/i18n'
import type { InvitationRole } from '@capacitylens/shared/account/types'
import { isAccountEmail } from '@capacitylens/shared/account/validation'
import type { TeamInvitation } from '@/account/teamAccessTypes'
import type { FieldError } from '@/hooks/useFieldError'
import { resolveErrorMessage } from '@/lib/errorMessage'
import type { StoreState } from '@/store/types'
import { isUnknownTeamMutationError, unwrapTeamError } from './useTeamDirectory'

interface MemberInviteDependencies {
  requestCompanyId: () => string
  isActiveCompany: (companyId: string) => boolean
  withMemberAction: (body: (companyId: string) => Promise<void>) => Promise<void>
  fail: FieldError['fail']
  clear: FieldError['clear']
  setNotice: StoreState['setNotice']
  reloadInvites: () => Promise<void>
  reconcileUnknownMutation: (message: string, errorField?: string | null) => Promise<void>
}

/** One-time acceptance link returned when mail delivery is not configured. */
export interface IssuedInviteLink {
  /** Opaque client counter used as React key so the bearer URL never enters React fiber keys. */
  id: number
  email: string
  url: string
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

function readDeliveryFields(data: { emailed: boolean }) {
  return {
    emailed: data.emailed,
    inviteUrl: 'inviteUrl' in data && typeof data.inviteUrl === 'string' ? data.inviteUrl : null,
    linkUnavailable: 'linkUnavailable' in data && data.linkUnavailable === true,
  }
}

/** Holds the invitation draft, one-time copyable link state, and invitation mutations. */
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

  const createActions = (deps: MemberInviteDependencies) => ({
    submitInvite: async () => {
      deps.clear()
      deps.requestCompanyId()
      const email = invitationPreauthorizedEmail.trim()
      if (!email) return deps.fail('invite', m.settings_invite_email_required())
      if (!isAccountEmail(email)) return deps.fail('invite', m.identity_err_email())
      await deps.withMemberAction(async (companyId) => {
        try {
          const { data } = await invitationCreation.mutateAsync({
            body: { companyId, role: inviteRole, email },
          })
          scrubInviteMutationCache()
          if (!deps.isActiveCompany(companyId)) return
          const delivery = readDeliveryFields(data)
          if (delivery.emailed) {
            deps.setNotice(m.settings_invite_emailed({ address: email }))
          } else if (delivery.inviteUrl) {
            presentIssuedInviteLink(email, delivery.inviteUrl)
            deps.setNotice(m.settings_invite_link_created({ address: email }))
          } else if (delivery.linkUnavailable) {
            deps.setNotice(m.settings_invite_link_unavailable(), 'warning')
          } else {
            deps.setNotice(m.settings_invite_not_emailed(), 'warning')
          }
          setInvitationPreauthorizedEmail('')
          deps.clear()
          closeInviteDialog()
          void deps.reloadInvites()
        } catch (error) {
          scrubInviteMutationCache()
          if (!deps.isActiveCompany(companyId)) return
          const failure = readApiFailure(error)
          if (failure?.status === 409 && failure.code === 'E_ACCOUNT_KIT_INVITATION_PENDING') {
            deps.fail('invite', m.settings_invite_already_pending({ address: email }))
            void deps.reloadInvites()
            return
          }
          if (isUnknownTeamMutationError(error)) {
            void deps.reloadInvites()
            const message = failure
              ? m.settings_members_unknown_invite_creation()
              : m.settings_members_error_detail({
                  message: m.settings_members_unknown_invite_creation(),
                  error: resolveErrorMessage(unwrapTeamError(error)),
                })
            await deps.reconcileUnknownMutation(message, 'invite-form')
            return
          }
          deps.fail(
            'invite',
            failure?.message ??
              m.settings_members_err_create_invite({ status: failure?.status ?? 0 })
          )
        }
      })
    },

    revokeInvite: (id: string) =>
      deps.withMemberAction(async (companyId) => {
        try {
          await invitationRevocation.mutateAsync({ params: { companyId, id } })
          if (!deps.isActiveCompany(companyId)) return
          deps.setNotice(m.settings_members_invite_revoked())
          void deps.reloadInvites()
        } catch (error) {
          if (!deps.isActiveCompany(companyId)) return
          const failure = readApiFailure(error)
          if (isUnknownTeamMutationError(error)) {
            void deps.reloadInvites()
            const message = failure
              ? m.settings_members_unknown_invite_revocation()
              : m.settings_members_error_detail({
                  message: m.settings_members_unknown_invite_revocation(),
                  error: resolveErrorMessage(unwrapTeamError(error)),
                })
            await deps.reconcileUnknownMutation(message)
            return
          }
          deps.fail(
            null,
            failure?.message ??
              m.settings_members_err_revoke_invite({ status: failure?.status ?? 0 })
          )
        }
      }),

    resendInvite: (invitation: TeamInvitation) =>
      deps.withMemberAction(async (companyId) => {
        try {
          const { data } = await invitationDelivery.mutateAsync({
            params: { companyId, id: invitation.id },
          })
          scrubInviteMutationCache()
          if (!deps.isActiveCompany(companyId)) return
          const delivery = readDeliveryFields(data)
          if (delivery.emailed) {
            deps.setNotice(m.settings_invite_resent({ email: invitation.preauthEmail }))
          } else if (delivery.inviteUrl) {
            presentIssuedInviteLink(invitation.preauthEmail, delivery.inviteUrl)
            deps.setNotice(m.settings_invite_link_reissued({ email: invitation.preauthEmail }))
          } else if (delivery.linkUnavailable) {
            deps.setNotice(m.settings_invite_link_unavailable(), 'warning')
          } else {
            deps.setNotice(m.settings_invite_not_emailed(), 'warning')
          }
          void deps.reloadInvites()
        } catch (error) {
          scrubInviteMutationCache()
          if (!deps.isActiveCompany(companyId)) return
          const failure = readApiFailure(error)
          if (isUnknownTeamMutationError(error)) {
            void deps.reloadInvites()
            const message = failure
              ? m.settings_members_unknown_invite_resend()
              : m.settings_members_error_detail({
                  message: m.settings_members_unknown_invite_resend(),
                  error: resolveErrorMessage(unwrapTeamError(error)),
                })
            await deps.reconcileUnknownMutation(message)
            return
          }
          deps.fail(null, failure?.message ?? m.settings_invite_resend_failed())
          if (failure?.status === 404) void deps.reloadInvites()
        }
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
