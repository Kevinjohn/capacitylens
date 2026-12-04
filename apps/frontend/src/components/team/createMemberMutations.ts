import { m } from '@/i18n'
import type { MembershipStatus } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import { resolveRefusalMessage, teamAccessApi } from '@/account/teamAccessApi'
import type { TeamMember as Member, TeamSnapshot } from '@/account/teamAccessApi'
import { resolveErrorMessage } from '@/lib/errorMessage'
import type { MemberOperationDependencies } from './MemberOperationDependencies'
import type { createMemberAccessReconciliation } from './createMemberAccessReconciliation'
import type { Route } from '@capacitylens/backend/registry'
import type { RouteMutation } from '@/api/queryClient'

/** Authorized request and refresh callbacks needed for member changes. */
export interface MemberMutationDependencies extends Pick<
  MemberOperationDependencies,
  'withMemberAction' | 'isActiveCompany' | 'fail' | 'setNotice'
> {
  reconcileUnknownMutation: ReturnType<
    typeof createMemberAccessReconciliation
  >['reconcileUnknownMutation']
  reload: () => void
  applyTeamPatch?: (updater: (current: TeamSnapshot) => TeamSnapshot) => boolean
  /** The generated sign-out-everywhere mutation, run through TanStack Query. */
  revokeMemberSessions: (request: Route.Request<'api.member_sessions.destroy'>) => Promise<unknown>
  /** The generated sign-in tracking, role and status mutations, run through TanStack Query. */
  setMemberSignInTracking: RouteMutation<'api.member_sign_in_tracking.update'>
  changeMemberRole: RouteMutation<'api.members.update'>
  changeMemberStatus: RouteMutation<'api.member_status.update'>
  /** The generated admission decision mutation, which Approve access sends. */
  decideAdmission: RouteMutation<'api.admission_decisions.store'>
}

function createSignInTrackingMutation(dependencies: MemberMutationDependencies) {
  return (next: boolean) =>
    dependencies.withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.setMemberSignInTracking(
          dependencies.setMemberSignInTracking,
          { companyId, enabled: next }
        )
        if (!dependencies.isActiveCompany(companyId)) return
        if (result.kind !== 'ok') {
          dependencies.fail(
            null,
            resolveRefusalMessage(
              result,
              m.settings_members_err_sign_in_tracking({ status: result.status })
            )
          )
          dependencies.reload()
          return
        }
        dependencies.setNotice(
          result.value
            ? m.settings_members_sign_in_tracking_enabled()
            : m.settings_members_sign_in_tracking_disabled()
        )
        const enabled = result.value
        const patched =
          dependencies.applyTeamPatch?.((current) => {
            if (!enabled) {
              return {
                ...current,
                signInTrackingEnabled: false,
                members: current.members.map((member) => ({ ...member, signInConfirmed: null })),
              }
            }
            if (current.signInTrackingEnabled) return current
            return {
              ...current,
              signInTrackingEnabled: true,
              members: current.members.map((member) => ({
                ...member,
                signInConfirmed: member.isSelf,
              })),
            }
          }) ?? false
        if (!patched) dependencies.reload()
      } catch (cause) {
        // Report the member mutation failure and refresh authoritative directory state.
        dependencies.fail(null, m.settings_err_server({ error: resolveErrorMessage(cause) }))
        dependencies.reload()
      }
    })
}

function createRoleMutation(dependencies: MemberMutationDependencies) {
  return async (member: Member, nextRole: Role) => {
    if (nextRole === member.role) return
    await dependencies.withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.changeMemberRole(
          dependencies.changeMemberRole,
          companyId,
          member.userId,
          nextRole
        )
        if (!dependencies.isActiveCompany(companyId)) return
        if (result.kind !== 'ok') {
          if (result.kind === 'unknown') {
            await dependencies.reconcileUnknownMutation(m.settings_members_unknown_role_change())
            return
          }
          dependencies.fail(
            null,
            resolveRefusalMessage(
              result,
              m.settings_members_err_change_role({ status: result.status })
            )
          )
          return
        }
        dependencies.setNotice(m.settings_members_role_updated())
        dependencies.reload()
      } catch (cause) {
        // A role-change request may have committed; reload the directory before another attempt.
        await dependencies.reconcileUnknownMutation(
          m.settings_members_error_detail({
            message: m.settings_members_unknown_role_change(),
            error: resolveErrorMessage(cause),
          })
        )
      }
    })
  }
}

function createStatusMutation(dependencies: MemberMutationDependencies) {
  return async (member: Member, nextStatus: MembershipStatus) => {
    if (nextStatus === member.status) return
    await dependencies.withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.changeMemberStatus(
          dependencies.changeMemberStatus,
          companyId,
          member.userId,
          nextStatus
        )
        if (!dependencies.isActiveCompany(companyId)) return
        if (result.kind !== 'ok') {
          if (result.kind === 'unknown') {
            await dependencies.reconcileUnknownMutation(m.settings_members_unknown_status_change())
            return
          }
          dependencies.fail(
            null,
            resolveRefusalMessage(
              result,
              m.settings_members_err_change_status({ status: result.status })
            )
          )
          return
        }
        dependencies.setNotice(m.settings_members_status_changed())
        dependencies.reload()
      } catch (cause) {
        // An uncertain membership-status change requires authoritative reconciliation before another action.
        await dependencies.reconcileUnknownMutation(
          m.settings_members_error_detail({
            message: m.settings_members_unknown_status_change(),
            error: resolveErrorMessage(cause),
          })
        )
      }
    })
  }
}

function createSessionRevocation(dependencies: MemberMutationDependencies) {
  return async (member: Member) => {
    await dependencies.withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.readSessionRevocation(
          dependencies.revokeMemberSessions({ params: { companyId, userId: member.userId } })
        )
        if (!dependencies.isActiveCompany(companyId)) return
        if (result.kind !== 'ok') {
          if (result.kind === 'unknown') {
            await dependencies.reconcileUnknownMutation(
              m.settings_members_unknown_revoke_sessions()
            )
            return
          }
          dependencies.fail(
            null,
            resolveRefusalMessage(
              result,
              m.settings_members_err_revoke_sessions({ status: result.status })
            )
          )
          return
        }
        dependencies.setNotice(m.settings_members_sessions_revoked())
      } catch (cause) {
        // The revocation may have committed; reload the directory before another attempt.
        await dependencies.reconcileUnknownMutation(
          m.settings_members_error_detail({
            message: m.settings_members_unknown_revoke_sessions(),
            error: resolveErrorMessage(cause),
          })
        )
      }
    })
  }
}

/**
 * Approves a member whose admission approval is not granted, through the same decision route as
 * Waiting for approval. Approval never lifts a suspension; the server keeps the membership as is.
 */
function createAccessApproval(dependencies: MemberMutationDependencies) {
  return async (member: Member) => {
    await dependencies.withMemberAction(async (companyId) => {
      try {
        const result = await teamAccessApi.decideAdmission(
          dependencies.decideAdmission,
          member.userId,
          'approve'
        )
        if (!dependencies.isActiveCompany(companyId)) return
        if (result.kind === 'ok') {
          dependencies.setNotice(m.settings_members_access_approved())
          // Active Admins can become ownership transfer candidates only when the server confirms
          // full admission standing (including any allowed-domain requirement), so reread for them.
          const mayChangeOwnershipCandidate = member.role === 'admin' && member.status === 'active'
          const patched =
            !mayChangeOwnershipCandidate &&
            (dependencies.applyTeamPatch?.((current) => ({
              ...current,
              members: current.members.map((item) =>
                item.userId === member.userId ? { ...item, needsApproval: false } : item
              ),
              admissionRequests: current.admissionRequests.filter(
                (request) => request.userId !== member.userId
              ),
            })) ??
              false)
          if (!patched) dependencies.reload()
          return
        }
        dependencies.fail(null, resolveRefusalMessage(result, m.settings_admission_failed()))
      } catch (cause) {
        if (!dependencies.isActiveCompany(companyId)) return
        console.warn('Member access approval failed', cause)
        dependencies.fail(null, m.settings_admission_failed())
      }
      // A refused or failed decision may still reflect a change made elsewhere; reread the shared team query.
      dependencies.reload()
    })
  }
}

/** Builds role, invitation, and lifecycle actions for team members. */
export function createMemberMutations(dependencies: MemberMutationDependencies) {
  return {
    changeSignInTracking: createSignInTrackingMutation(dependencies),
    changeRole: createRoleMutation(dependencies),
    changeStatus: createStatusMutation(dependencies),
    revokeSessions: createSessionRevocation(dependencies),
    approveAccess: createAccessApproval(dependencies),
  }
}
