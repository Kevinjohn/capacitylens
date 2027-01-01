import { m } from '@/i18n'
import type { MembershipStatus } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import type { TeamMember as Member } from '@/account/teamAccessTypes'
import { readApiFailure } from '@/api/productHttpError'
import type { RouteMutation } from '@/api/queryClient'
import type { FieldError } from '@/hooks/useFieldError'
import { resolveErrorMessage } from '@/lib/errorMessage'
import type { StoreState } from '@/store/types'
import { isUnknownTeamMutationError, unwrapTeamError } from './useTeamDirectory'

/** Shared action runners and mutation functions for member management. */
export interface MemberMutationDependencies {
  isActiveCompany: (companyId: string) => boolean
  withMemberAction: (body: (companyId: string) => Promise<void>) => Promise<void>
  fail: FieldError['fail']
  setNotice: StoreState['setNotice']
  reconcileUnknownMutation: (message: string, afterReload?: string) => Promise<void>
  reload: () => void
  revokeMemberSessions: RouteMutation<'api.member_sessions.destroy'>
  changeMemberRole: RouteMutation<'api.members.update'>
  changeMemberStatus: RouteMutation<'api.member_status.update'>
  decideAdmission: RouteMutation<'api.admission_decisions.store'>
}

async function handleMemberMutationError(
  dependencies: MemberMutationDependencies,
  companyId: string,
  error: unknown,
  messages: {
    unknown: string
    directoryShowsResult?: boolean
    fallback: (status: number) => string
  }
): Promise<void> {
  if (!dependencies.isActiveCompany(companyId)) return
  const failure = readApiFailure(error)
  if (failure && !isUnknownTeamMutationError(error)) {
    dependencies.fail(null, failure.message ?? messages.fallback(failure.status))
    return
  }
  const message = failure
    ? messages.unknown
    : m.settings_members_error_detail({
        message: messages.unknown,
        error: resolveErrorMessage(unwrapTeamError(error)),
      })
  await dependencies.reconcileUnknownMutation(
    message,
    messages.directoryShowsResult === false ? messages.unknown : undefined
  )
}

/** Builds role, status, session revocation, and approval actions for members. */
export function createMemberMutations(dependencies: MemberMutationDependencies) {
  return {
    changeRole: async (member: Member, nextRole: Role) => {
      if (nextRole === member.role) return
      await dependencies.withMemberAction(async (companyId) => {
        try {
          await dependencies.changeMemberRole({
            params: { companyId, userId: member.userId },
            body: { role: nextRole },
          })
          if (!dependencies.isActiveCompany(companyId)) return
          dependencies.setNotice(m.settings_members_role_updated())
          dependencies.reload()
        } catch (error) {
          await handleMemberMutationError(dependencies, companyId, error, {
            unknown: m.settings_members_unknown_role_change(),
            fallback: (status) => m.settings_members_err_change_role({ status }),
          })
        }
      })
    },

    changeStatus: async (member: Member, nextStatus: MembershipStatus) => {
      if (nextStatus === member.status) return
      await dependencies.withMemberAction(async (companyId) => {
        try {
          await dependencies.changeMemberStatus({
            params: { companyId, userId: member.userId },
            body: { status: nextStatus },
          })
          if (!dependencies.isActiveCompany(companyId)) return
          dependencies.setNotice(m.settings_members_status_changed())
          dependencies.reload()
        } catch (error) {
          await handleMemberMutationError(dependencies, companyId, error, {
            unknown: m.settings_members_unknown_status_change(),
            fallback: (status) => m.settings_members_err_change_status({ status }),
          })
        }
      })
    },

    revokeSessions: async (member: Member) => {
      await dependencies.withMemberAction(async (companyId) => {
        try {
          await dependencies.revokeMemberSessions({
            params: { companyId, userId: member.userId },
          })
          if (!dependencies.isActiveCompany(companyId)) return
          dependencies.setNotice(m.settings_members_sessions_revoked())
        } catch (error) {
          await handleMemberMutationError(dependencies, companyId, error, {
            unknown: m.settings_members_unknown_revoke_sessions(),
            directoryShowsResult: false,
            fallback: (status) => m.settings_members_err_revoke_sessions({ status }),
          })
        }
      })
    },

    approveAccess: async (member: Member) => {
      await dependencies.withMemberAction(async (companyId) => {
        try {
          await dependencies.decideAdmission({
            params: { userId: member.userId },
            body: { decision: 'approve' },
          })
          if (!dependencies.isActiveCompany(companyId)) return
          dependencies.setNotice(m.settings_members_access_approved())
          dependencies.reload()
        } catch (error) {
          if (!dependencies.isActiveCompany(companyId)) return
          const failure = readApiFailure(error)
          if (failure) {
            dependencies.fail(null, failure.message ?? m.settings_admission_failed())
          } else {
            console.warn('Member access approval failed', error)
            dependencies.fail(null, m.settings_admission_failed())
          }
          dependencies.reload()
        }
      })
    },
  }
}
