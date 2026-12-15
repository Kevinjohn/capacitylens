import { getMasqueradeToken } from '@/api/masqueradeToken'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SetStateAction } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '@/api/queryClient'
import { m } from '@/i18n'
import { ROLES } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import type { TeamInvitation, TeamMember as Member } from '@/account/teamAccessTypes'
import { useAuth } from '@/auth/authContext'
import { useAccessGrant } from '@/auth/permissionContext'
import { useDeadlineClock } from '@/hooks/useDeadlineClock'
import { useExclusiveOperation } from '@/hooks/useExclusiveOperation'
import { useFieldError } from '@/hooks/useFieldError'
import { resolveRoleLabel } from '@/lib/accessCopy'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from '@/store/useStore'
import { useTeamDirectory } from './useTeamDirectory'
import { useMemberInvites } from './useMemberInvites'
import { useMemberResourceLinkRequests } from './useMemberResourceLinkRequest'
import { createMemberMutations } from './createMemberMutations'
import { startMasquerade } from '@/auth/companyTransition'
import { STATUS_FOR_ACTION } from './memberConfirmationCopy'
import type { MemberConfirmation, MemberConfirmationAction } from './memberConfirmationCopy'
import { useResourceListModel } from '@/components/resources/useResourceListModel'
import { useMemberList } from './useMemberList'
import { useInvitationList } from './useInvitationList'

const NO_INVITES: readonly TeamInvitation[] = Object.freeze([])
const ASSIGNABLE_ROLES: readonly Role[] = ROLES.filter((role) => role !== 'owner')

function selectAuthorizedDirectory(directory: ReturnType<typeof useTeamDirectory>['directory']) {
  if (directory.kind === 'ready') return directory.snapshot
  if (directory.kind === 'error' && directory.content.kind === 'authorized') {
    return directory.content.snapshot
  }
  return null
}

function pickNextInviteDeadline(invites: readonly TeamInvitation[], clock: number): number | null {
  const nextExpiry = invites
    .map((invite) => Date.parse(invite.expiresAt))
    .filter((expiry) => Number.isFinite(expiry) && expiry > clock)
    .reduce((nearest, expiry) => Math.min(nearest, expiry), Number.POSITIVE_INFINITY)
  return Number.isFinite(nextExpiry) ? nextExpiry : null
}

type RoleEdit = { member: Member; nextRole: Role }

type MemberDialog =
  | { kind: 'none' }
  | { kind: 'invite' }
  | { kind: 'editRole'; edit: RoleEdit }
  | { kind: 'confirm'; confirmation: MemberConfirmation }

function useMemberViewState(
  directoryKind: ReturnType<typeof useTeamDirectory>['directory']['kind']
) {
  const [activeDialog, setActiveDialog] = useState<MemberDialog>({ kind: 'none' })
  if (activeDialog.kind !== 'none' && (directoryKind === 'hidden' || directoryKind === 'error')) {
    setActiveDialog({ kind: 'none' })
  }
  const closeInviteDialog = () =>
    setActiveDialog((current) => (current.kind === 'invite' ? { kind: 'none' } : current))
  const setRoleEdit = (next: SetStateAction<RoleEdit | null>) => {
    setActiveDialog((current) => {
      const currentEdit = current.kind === 'editRole' ? current.edit : null
      const edit = typeof next === 'function' ? next(currentEdit) : next
      if (edit) return { kind: 'editRole', edit }
      return currentEdit ? { kind: 'none' } : current
    })
  }
  const setMemberConfirmation = (next: SetStateAction<MemberConfirmation | null>) => {
    setActiveDialog((current) => {
      const currentConfirmation = current.kind === 'confirm' ? current.confirmation : null
      const confirmation = typeof next === 'function' ? next(currentConfirmation) : next
      if (confirmation) return { kind: 'confirm', confirmation }
      return currentConfirmation ? { kind: 'none' } : current
    })
  }
  const [openMenuFor, setOpenMenuFor] = useState<string | null>(null)
  return {
    roleEdit: activeDialog.kind === 'editRole' ? activeDialog.edit : null,
    setRoleEdit,
    memberConfirmation: activeDialog.kind === 'confirm' ? activeDialog.confirmation : null,
    setMemberConfirmation,
    inviteDialogOpen: activeDialog.kind === 'invite',
    openInviteDialog: () => setActiveDialog({ kind: 'invite' }),
    closeInviteDialog,
    openMenuFor,
    setOpenMenuFor,
  }
}

function useIsMounted() {
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return useCallback(() => mounted.current, [])
}

/** Coordinates member reads, invitations, and access mutations for the active company. */
export function useMembersOrchestration(activeCompanyId: string | null) {
  const { user } = useAuth()
  const setNotice = useStore((state) => state.setNotice)
  const { error, errorField, errorId, fail, clear } = useFieldError()
  const enabled = user !== null
  const actionContext = getMasqueradeToken()
  const isMounted = useIsMounted()
  const directoryState = useTeamDirectory({
    enabled,
    activeCompanyId,
    fail,
    clear,
    error,
  })
  const memberOperation = useExclusiveOperation()
  const authorizedDirectory = selectAuthorizedDirectory(directoryState.directory)
  const viewerRole = authorizedDirectory?.viewerRole

  const memberLists = {
    active: useMemberList('active', { companyId: activeCompanyId, enabled }),
    suspended: useMemberList('suspended', { companyId: activeCompanyId, enabled }),
  }
  const { permissions } = useAccessGrant()
  const invitationList = useInvitationList({
    companyId: activeCompanyId,
    enabled: enabled && permissions.includes('invitations:manage'),
  })
  const renderedAt = useDeadlineClock({
    pickNextDeadline: (clock) =>
      pickNextInviteDeadline(invitationList.data?.invitations ?? NO_INVITES, clock),
    readNow: Date.now,
  })

  const viewState = useMemberViewState(directoryState.directory.kind)
  const {
    resetInviteDraft,
    createActions: createInviteActions,
    ...inviteState
  } = useMemberInvites(viewState.closeInviteDialog)
  useEffect(() => {
    resetInviteDraft()
  }, [activeCompanyId, resetInviteDraft])
  useEffect(() => {
    const unauthorized =
      directoryState.directory.kind === 'hidden' ||
      (directoryState.directory.kind === 'error' &&
        directoryState.directory.content.kind === 'unavailable')
    if (unauthorized) resetInviteDraft()
  }, [directoryState.directory, resetInviteDraft])

  const resourceListModel = useResourceListModel()
  const resourceOrder = new Map(
    resourceListModel.people.map((resource, index) => [resource.id, index])
  )
  const resourceCandidates = [...(authorizedDirectory?.resourceCandidates ?? [])].sort(
    (left, right) =>
      (resourceOrder.get(left.resourceId) ?? Number.POSITIVE_INFINITY) -
      (resourceOrder.get(right.resourceId) ?? Number.POSITIVE_INFINITY)
  )

  const requestCompanyId = (): string => {
    if (!activeCompanyId) throw new Error(m.settings_members_err_no_active_company())
    return activeCompanyId
  }
  const isActiveCompany = useCallback(
    (companyId: string): boolean =>
      isMounted() &&
      useStore.getState().activeCompanyId === companyId &&
      getMasqueradeToken() === actionContext,
    [actionContext, isMounted]
  )
  const withMemberAction = (body: (companyId: string) => Promise<void>): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      const companyId = requestCompanyId()
      if (memberOperation.locked()) {
        resolve()
        return
      }
      memberOperation.run(async () => {
        await body(companyId)
        resolve()
      }, reject)
    })

  const reconcileUnknownMutation = async (
    message: string,
    field: string | null = null
  ): Promise<void> => {
    const companyId = requestCompanyId()
    if (!isActiveCompany(companyId)) return
    try {
      const read = await directoryState.reconcileDirectory()
      if (!isActiveCompany(companyId)) return
      if (!read) {
        fail(
          field,
          m.settings_members_reconcile_reload_failed({
            message,
            error: m.settings_members_err_authoritative_reload(),
          })
        )
        return
      }
      setNotice(m.settings_members_reconcile_directory({ message }), 'warning')
    } catch (cause) {
      if (!isActiveCompany(companyId)) return
      fail(
        field,
        m.settings_members_reconcile_reload_failed({
          message,
          error: resolveErrorMessage(cause),
        })
      )
    }
  }

  const sessionRevocation = useMutation(api.api.memberSessions.destroy.mutationOptions())
  const signInTrackingChange = useMutation(api.api.memberSignInTracking.update.mutationOptions())
  const roleChange = useMutation(api.api.members.update.mutationOptions())
  const statusChange = useMutation(api.api.memberStatus.update.mutationOptions())
  const admissionDecision = useMutation(api.api.admissionDecisions.store.mutationOptions())

  const actions = createMemberMutations({
    isActiveCompany,
    withMemberAction,
    fail,
    setNotice,
    reconcileUnknownMutation,
    reload: () => void directoryState.reload(),
    revokeMemberSessions: sessionRevocation.mutateAsync,
    setMemberSignInTracking: signInTrackingChange.mutateAsync,
    changeMemberRole: roleChange.mutateAsync,
    changeMemberStatus: statusChange.mutateAsync,
    decideAdmission: admissionDecision.mutateAsync,
  })
  const inviteActions = createInviteActions({
    requestCompanyId,
    isActiveCompany,
    withMemberAction,
    fail,
    clear,
    setNotice,
    reloadInvites: invitationList.reload,
    reconcileUnknownMutation,
  })

  const chooseMemberAction = (action: MemberConfirmationAction, member: Member) => {
    viewState.setOpenMenuFor(null)
    viewState.setMemberConfirmation({ kind: action, member })
  }
  const confirmedMemberAction = () => {
    const pending = viewState.memberConfirmation
    if (!pending) return
    viewState.setMemberConfirmation(null)
    switch (pending.kind) {
      case 'masquerade':
        if (activeCompanyId) void startMasquerade(activeCompanyId, pending.member.userId)
        return
      case 'suspend':
      case 'restore':
        void actions.changeStatus(pending.member, STATUS_FOR_ACTION[pending.kind])
        return
      case 'revokeSessions':
        void actions.revokeSessions(pending.member)
        return
    }
  }

  const getResourceLinkRequest = useMemberResourceLinkRequests({
    companyId: activeCompanyId,
    reload: directoryState.reload,
  })

  return {
    activeCompanyId,
    enabled,
    directory: directoryState.directory,
    error,
    errorField,
    errorId,
    clear,
    reload: () => void directoryState.reload(),
    getResourceLinkRequest,
    memberLists,
    resourceCandidates,
    myRole: viewerRole,
    mayManageInvites: permissions.includes('invitations:manage'),
    mayManageSignInTracking: permissions.includes('members:signInTracking'),
    roleOptions: ASSIGNABLE_ROLES.map((value) => ({ value, label: resolveRoleLabel(value) })),
    changeSignInTracking: actions.changeSignInTracking,
    busy: memberOperation.busy,
    ...inviteState,
    ...inviteActions,
    invitationList,
    renderedAt,
    ...viewState,
    chooseMemberAction,
    confirmedMemberAction,
    changeRole: actions.changeRole,
    approveAccess: actions.approveAccess,
  }
}
