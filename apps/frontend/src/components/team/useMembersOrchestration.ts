import { getMasqueradeToken } from '@/api/masqueradeToken'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SetStateAction } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '@/api/queryClient'
import { m } from '@/i18n'
import type { Role } from '@capacitylens/shared/domain/access'
import type { TeamInvitation, TeamMember as Member } from '@/account/teamAccessApi'
import { useAuth } from '@/auth/authContext'
import { useAccessGrant } from '@/auth/permissionContext'
import { useDeadlineClock } from '@/hooks/useDeadlineClock'
import { useExclusiveOperation } from '@/hooks/useExclusiveOperation'
import { useFieldError } from '@/hooks/useFieldError'
import { useStore } from '@/store/useStore'
import type { StoreState } from '@/store/types'
import { useTeamDirectory } from './useTeamDirectory'
import { useMemberInvites } from './useMemberInvites'
import { useMemberResourceLinkRequests } from './useMemberResourceLinkRequest'
import { createMemberAccessReconciliation } from './createMemberAccessReconciliation'
import { createMemberMutations } from './createMemberMutations'
import type { MemberMutationDependencies } from './createMemberMutations'
import { startMasquerade } from '@/auth/companyTransition'
import { STATUS_FOR_ACTION } from './memberConfirmationCopy'
import type { MemberConfirmation, MemberConfirmationAction } from './memberConfirmationCopy'
import { buildMemberDirectoryPresentation } from './buildMemberDirectoryPresentation'
import { useResourceListModel } from '@/components/resources/useResourceListModel'
import { useTeamMemberQueryControls } from './teamMemberQuery'
import type { TeamMemberQuery } from '@/account/teamAccessApi'

const NO_INVITES: readonly TeamInvitation[] = Object.freeze([])

function selectAuthorizedDirectory(directory: ReturnType<typeof useTeamDirectory>['directory']) {
  switch (directory.kind) {
    case 'ready':
      return directory.snapshot
    case 'error':
      return directory.content.kind === 'authorized' ? directory.content.snapshot : null
    case 'hidden':
    case 'loading':
      return null
  }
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
  const [inactiveOpen, setInactiveOpen] = useState(false)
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
    inactiveOpen,
    setInactiveOpen,
  }
}

function useActionStatusFocus(busy: boolean) {
  const actionStatusRef = useRef<HTMLParagraphElement>(null)
  const setActionStatusElement = useCallback((element: HTMLParagraphElement | null) => {
    actionStatusRef.current = element
  }, [])
  useEffect(() => {
    if (busy) actionStatusRef.current?.focus()
  }, [busy])
  return setActionStatusElement
}

function createConfirmationActions(
  activeCompanyId: string | null,
  state: ReturnType<typeof useMemberViewState>,
  actions: ReturnType<typeof createMemberMutations>,
  navigate: (to: string) => void
) {
  const chooseMemberAction = (action: MemberConfirmationAction, member: Member) => {
    state.setOpenMenuFor(null)
    state.setMemberConfirmation({ kind: action, member })
  }
  const confirmMemberAction = () => {
    if (!state.memberConfirmation) return
    const pending = state.memberConfirmation
    state.setMemberConfirmation(null)
    switch (pending.kind) {
      case 'masquerade':
        if (activeCompanyId) void startMasquerade(activeCompanyId, pending.member.userId, navigate)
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
  return { chooseMemberAction, confirmMemberAction }
}

interface MemberDirectoryStateInput {
  activeCompanyId: string | null
  memberQuery: TeamMemberQuery
  enabled: boolean
  fail: ReturnType<typeof useFieldError>['fail']
  clear: ReturnType<typeof useFieldError>['clear']
  error: ReturnType<typeof useFieldError>['error']
  setNotice: StoreState['setNotice']
}

function useMemberDirectoryState(input: MemberDirectoryStateInput) {
  const mounted = useRef(true)
  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const actionContext = getMasqueradeToken()
  const directoryState = useTeamDirectory({
    enabled: input.enabled,
    activeCompanyId: input.activeCompanyId,
    memberQuery: input.memberQuery,
    fail: input.fail,
    clear: input.clear,
    error: input.error,
  })
  // One member or invitation action runs at a time; its busy flag drives the busy announcement.
  const memberOperation = useExclusiveOperation()
  const authorizedDirectory = selectAuthorizedDirectory(directoryState.directory)
  const members = authorizedDirectory?.members ?? null
  const viewerRole = authorizedDirectory?.viewerRole
  const invites = authorizedDirectory?.invites ?? NO_INVITES
  const resourceCandidates = authorizedDirectory?.resourceCandidates ?? []
  const requestCompanyId = (): string => {
    if (!input.activeCompanyId) throw new Error(m.settings_members_err_no_active_company())
    return input.activeCompanyId
  }
  const isActiveCompany = (companyId: string): boolean =>
    mounted.current &&
    useStore.getState().activeCompanyId === companyId &&
    getMasqueradeToken() === actionContext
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
  const renderedAt = useDeadlineClock({
    pickNextDeadline: (clock) => pickNextInviteDeadline(invites, clock),
    readNow: Date.now,
  })
  return {
    ...directoryState,
    busy: memberOperation.busy,
    members,
    viewerRole,
    resourceCandidates,
    renderedAt,
    actionDependencies: {
      requestCompanyId,
      isActiveCompany,
      withMemberAction,
      fail: input.fail,
      setNotice: input.setNotice,
    },
  }
}

// The server answers a page past the end, such as after the last member on it was suspended, with
// the section's last page; follow it so the next Previous or Next starts from the page shown.
function useServerPageClamp(
  directoryState: Pick<ReturnType<typeof useTeamDirectory>, 'directory' | 'pageSettled'>,
  memberQuery: Pick<
    ReturnType<typeof useTeamMemberQueryControls>,
    'setActivePage' | 'setInactivePage'
  >
) {
  const pages = selectAuthorizedDirectory(directoryState.directory)?.memberPages
  const { pageSettled } = directoryState
  const { setActivePage, setInactivePage } = memberQuery
  useEffect(() => {
    // Cached pages can predate a clamp, so follow only an answer read for the page shown now.
    if (!pages || !pageSettled) return
    setActivePage(pages.active.currentPage)
    setInactivePage(pages.inactive.currentPage)
  }, [pages, pageSettled, setActivePage, setInactivePage])
}

interface MemberMutationStateInput {
  activeCompanyId: string | null
  clear: ReturnType<typeof useFieldError>['clear']
  viewState: ReturnType<typeof useMemberViewState>
  createInviteActions: ReturnType<typeof useMemberInvites>['createActions']
  directoryState: ReturnType<typeof useMemberDirectoryState>
  memberWrites: Pick<
    MemberMutationDependencies,
    | 'revokeMemberSessions'
    | 'setMemberSignInTracking'
    | 'changeMemberRole'
    | 'changeMemberStatus'
    | 'decideAdmission'
  >
  navigate: (to: string) => void
}

function createMemberMutationState(input: MemberMutationStateInput) {
  const reconciliation = createMemberAccessReconciliation({
    ...input.directoryState.actionDependencies,
    reconcileDirectory: input.directoryState.reconcileDirectory,
  })
  const actions = createMemberMutations({
    ...input.directoryState.actionDependencies,
    ...reconciliation,
    reload: input.directoryState.reload,
    applyTeamPatch: input.directoryState.applyTeamPatch,
    ...input.memberWrites,
  })
  const inviteActions = input.createInviteActions({
    clear: input.clear,
    ...input.directoryState.actionDependencies,
    reloadInvites: input.directoryState.reloadInvites,
    applyTeamPatch: input.directoryState.applyTeamPatch,
    reconcileUnknownMutation: reconciliation.reconcileUnknownMutation,
  })
  return {
    actions,
    inviteActions,
    confirmationActions: createConfirmationActions(
      input.activeCompanyId,
      input.viewState,
      actions,
      input.navigate
    ),
  }
}

/** Coordinates member reads, invitations, and access mutations for the active company. */
export function useMembersOrchestration(activeCompanyId: string | null) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const setNotice = useStore((state) => state.setNotice)
  const { error, errorField, errorId, fail, clear } = useFieldError()
  const enabled = user !== null
  const memberQuery = useTeamMemberQueryControls()
  const directoryState = useMemberDirectoryState({
    activeCompanyId,
    memberQuery: memberQuery.query,
    enabled,
    fail,
    clear,
    error,
    setNotice,
  })
  const viewState = useMemberViewState(directoryState.directory.kind)
  const memberInvites = useMemberInvites(viewState.closeInviteDialog)
  const { resetInviteDraft, createActions: createInviteActions, ...inviteState } = memberInvites
  useEffect(() => {
    const unauthorized =
      directoryState.directory.kind === 'hidden' ||
      (directoryState.directory.kind === 'error' &&
        directoryState.directory.content.kind === 'unavailable')
    if (unauthorized) resetInviteDraft()
  }, [directoryState.directory, resetInviteDraft])
  // Candidate eligibility comes from the server; local Resources state affects only presentation order. Never intersect the candidate set with a potentially stale local roster.
  const resourceListModel = useResourceListModel()
  const resourceOrder = new Map(
    resourceListModel.people.map((resource, index) => [resource.id, index])
  )
  const resourceCandidates = [...directoryState.resourceCandidates].sort(
    (left, right) =>
      (resourceOrder.get(left.resourceId) ?? Number.POSITIVE_INFINITY) -
      (resourceOrder.get(right.resourceId) ?? Number.POSITIVE_INFINITY)
  )
  const sessionRevocation = useMutation(api.api.memberSessions.destroy.mutationOptions())
  const signInTrackingChange = useMutation(api.api.memberSignInTracking.update.mutationOptions())
  const roleChange = useMutation(api.api.members.update.mutationOptions())
  const statusChange = useMutation(api.api.memberStatus.update.mutationOptions())
  const admissionDecision = useMutation(api.api.admissionDecisions.store.mutationOptions())
  const mutationState = createMemberMutationState({
    activeCompanyId,
    clear,
    viewState,
    createInviteActions,
    directoryState,
    memberWrites: {
      revokeMemberSessions: sessionRevocation.mutateAsync,
      setMemberSignInTracking: signInTrackingChange.mutateAsync,
      changeMemberRole: roleChange.mutateAsync,
      changeMemberStatus: statusChange.mutateAsync,
      decideAdmission: admissionDecision.mutateAsync,
    },
    navigate: (to) => void navigate(to),
  })
  const getResourceLinkRequest = useMemberResourceLinkRequests({
    companyId: activeCompanyId,
    reload: directoryState.reload,
    acceptedReadGeneration: directoryState.acceptedReadGeneration,
    applyTeamPatch: directoryState.applyTeamPatch,
  })
  useServerPageClamp(directoryState, memberQuery)
  const setActionStatusElement = useActionStatusFocus(directoryState.busy)
  const { permissions } = useAccessGrant()
  return {
    activeCompanyId,
    enabled,
    directory: directoryState.directory,
    error,
    errorField,
    errorId,
    clear,
    reload: directoryState.reload,
    getResourceLinkRequest,
    members: directoryState.members,
    memberQuery,
    showingPreviousPage: directoryState.showingPreviousPage,
    resourceCandidates,
    ...buildMemberDirectoryPresentation(
      directoryState.members,
      permissions,
      directoryState.viewerRole
    ),
    changeSignInTracking: mutationState.actions.changeSignInTracking,
    busy: directoryState.busy,
    ...inviteState,
    ...mutationState.inviteActions,
    renderedAt: directoryState.renderedAt,
    ...viewState,
    setActionStatusElement,
    chooseMemberAction: mutationState.confirmationActions.chooseMemberAction,
    confirmedMemberAction: mutationState.confirmationActions.confirmMemberAction,
    changeRole: mutationState.actions.changeRole,
    approveAccess: mutationState.actions.approveAccess,
  }
}
