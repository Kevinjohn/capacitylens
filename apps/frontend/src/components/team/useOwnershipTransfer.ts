import { useCallback, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { m } from '@/i18n'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { TeamMember } from '@/account/teamAccessApi'
import { resolveRefusalMessage } from '@/account/accessResult'
import { api, clearScopedQueries } from '@/api/queryClient'
import type { ApiQueryScope, RouteMutation } from '@/api/queryClient'
import { useQueryScope } from '@/api/useQueryScope'
import { useAuth } from '@/auth/authContext'
import { useCan, usePermissionStatus } from '@/auth/permissionContext'
import { reprojectAccess } from '@/auth/reprojectAccess'
import { readFreshBootstrapDirectory } from '@/auth/useCompanySummaries'
import { teamQueryOptions, TeamReadError } from './useTeamDirectory'
import { useTeamMemberQuery } from './teamMemberQuery'
import { useStore } from '@/store/useStore'

interface OwnershipTransferState {
  available: boolean
  loading: boolean
  directoryLoaded: boolean
  candidates: readonly TeamMember[]
  busy: boolean
  error: string | null
}

export interface OwnershipTransferViewModel extends OwnershipTransferState {
  refresh(): Promise<void>
  transfer(targetUserId: string, confirmationId: string): Promise<void>
}

const EMPTY_MEMBERS: readonly TeamMember[] = []
type OwnershipTransferResult = Awaited<ReturnType<typeof teamAccessApi.transferOwnership>>

function useOwnerDirectory({
  companyId,
  available,
  scope,
  userId,
}: {
  companyId: string | null
  available: boolean
  scope: ApiQueryScope
  userId: string | null
}) {
  // The same team query the directory and admission requests read, so the list is held once. The
  // server lists every candidate whatever member page or search that read is on.
  const memberQuery = useTeamMemberQuery()
  const query = useQuery(
    teamQueryOptions(scope, companyId, { enabled: available && companyId !== null, memberQuery })
  )
  const members = query.isSuccess ? query.data.ownershipCandidates : EMPTY_MEMBERS
  const candidates = useMemo(
    () => members.filter((member) => member.ownershipCandidate && member.userId !== userId),
    [members, userId]
  )
  const error = readDirectoryError(query.error)
  const refresh = useCallback(async (): Promise<void> => {
    await query.refetch()
  }, [query])

  return {
    candidates,
    error,
    loading: query.isPending,
    loaded: query.isSuccess,
    refresh,
  }
}

function readDirectoryError(error: Error | null): string | null {
  if (error instanceof TeamReadError) {
    return resolveRefusalMessage(error.result, m.ownership_transfer_read_failed())
  }
  return error ? m.ownership_transfer_read_failed() : null
}

interface ReconcileCallerAccessInput {
  queryClient: QueryClient
  companyId: string
  userId: string | null
  refreshAuth: () => Promise<void>
}

async function reconcileCallerAccess({
  queryClient,
  companyId,
  userId,
  refreshAuth,
}: ReconcileCallerAccessInput): Promise<boolean> {
  clearScopedQueries(queryClient)
  const previousBootstrapRequestId =
    useStore.getState().companySummariesBootstrap?.requestId ?? null
  try {
    await refreshAuth()
  } catch (cause) {
    console.error('OwnershipTransferCard: authentication refresh failed', cause)
  }
  if (useStore.getState().activeCompanyId !== companyId) return true
  const seededByRefresh =
    readFreshBootstrapDirectory(userId) !== null &&
    useStore.getState().companySummariesBootstrap?.requestId !== previousBootstrapRequestId
  try {
    if (
      await (seededByRefresh
        ? reprojectAccess(companyId, { includeCompanySummaries: false })
        : reprojectAccess(companyId))
    ) {
      return true
    }
  } catch (cause) {
    console.error('OwnershipTransferCard: access refresh failed', cause)
  }
  if (useStore.getState().activeCompanyId === companyId) {
    useStore.getState().setActiveCompany(null)
    useStore.getState().setNotice(m.settings_members_access_refresh_failed(), 'error')
  }
  return false
}

async function sendTransfer(
  send: RouteMutation<'api.ownership_transfers.store'>,
  companyId: string,
  targetUserId: string,
  confirmationId: string
): Promise<OwnershipTransferResult | null> {
  try {
    return await teamAccessApi.transferOwnership(send, {
      companyId,
      targetUserId,
      confirmationId,
    })
  } catch (cause) {
    console.error('OwnershipTransferCard: transfer response was not received', cause)
    return null
  }
}

async function settleTransfer({
  queryClient,
  result,
  companyId,
  userId,
  refreshAuth,
  setError,
}: {
  queryClient: QueryClient
  result: OwnershipTransferResult | null
  companyId: string
  userId: string | null
  refreshAuth: () => Promise<void>
  setError: (message: string | null) => void
}): Promise<void> {
  if (result?.kind === 'ok') {
    if (await reconcileCallerAccess({ queryClient, companyId, userId, refreshAuth })) {
      useStore.getState().setNotice(m.ownership_transfer_success())
    }
    return
  }
  if (result === null || result.kind === 'unknown') {
    setError(m.ownership_transfer_uncertain())
    await reconcileCallerAccess({ queryClient, companyId, userId, refreshAuth })
    return
  }
  setError(resolveRefusalMessage(result, m.ownership_transfer_operation_failed()))
}

function useTransferOperation({
  companyId,
  userId,
  available,
  refreshAuth,
}: {
  companyId: string | null
  userId: string | null
  available: boolean
  refreshAuth: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const queryClient = useQueryClient()
  const { mutateAsync: sendOwnershipTransfer } = useMutation(
    api.api.ownershipTransfers.store.mutationOptions()
  )
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const transfer = useCallback(
    async (targetUserId: string, confirmationId: string): Promise<void> => {
      if (!available || companyId === null || targetUserId === '' || lock.current) return
      lock.current = true
      setBusy(true)
      setError(null)
      try {
        const result = await sendTransfer(
          sendOwnershipTransfer,
          companyId,
          targetUserId,
          confirmationId
        )
        await settleTransfer({ queryClient, result, companyId, userId, refreshAuth, setError })
      } finally {
        lock.current = false
        setBusy(false)
      }
    },
    [companyId, userId, available, refreshAuth, queryClient, sendOwnershipTransfer]
  )
  return { busy, error, transfer }
}

/** Reads current eligible Admins and performs one immediate ownership transfer. */
export function useOwnershipTransfer(
  companyId: string | null,
  refreshAuth: () => Promise<void>
): OwnershipTransferViewModel {
  const { user } = useAuth()
  const mayTransfer = useCan('ownership:transfer')
  const permissionStatus = usePermissionStatus()
  const masquerade = useStore((state) => state.masquerade)
  const scope = useQueryScope()
  const available =
    user !== null &&
    mayTransfer &&
    permissionStatus === 'resolved' &&
    masquerade.kind === 'inactive'
  const userId = user?.id ?? null
  const directory = useOwnerDirectory({
    companyId,
    available,
    scope,
    userId,
  })
  const operation = useTransferOperation({ companyId, userId, available, refreshAuth })

  return {
    available,
    loading: directory.loading,
    directoryLoaded: directory.loaded,
    candidates: directory.candidates,
    busy: operation.busy,
    error: operation.error ?? directory.error,
    refresh: directory.refresh,
    transfer: operation.transfer,
  }
}
