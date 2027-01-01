import { useCallback, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { m } from '@/i18n'
import type { TeamMember } from '@/account/teamAccessTypes'
import { api, clearScopedQueries } from '@/api/queryClient'
import { readApiFailure } from '@/api/productHttpError'
import { useQueryScope } from '@/api/useQueryScope'
import { useAuth } from '@/auth/authContext'
import { useCan, usePermissionStatus } from '@/auth/permissionContext'
import { reprojectAccess } from '@/auth/reprojectAccess'
import { isUnknownTeamMutationError, teamQueryOptions } from './useTeamDirectory'
import { useStore } from '@/store/useStore'

export interface OwnershipTransferViewModel {
  available: boolean
  loading: boolean
  directoryLoaded: boolean
  candidates: readonly TeamMember[]
  busy: boolean
  error: string | null
  refresh(): Promise<void>
  transfer(targetUserId: string, confirmationId: string): Promise<void>
}

const EMPTY_MEMBERS: readonly TeamMember[] = []

function readDirectoryError(error: Error | null): string | null {
  if (!error) return null
  const failure = readApiFailure(error)
  return failure?.message ?? m.ownership_transfer_read_failed()
}

async function reconcileCallerAccess(
  queryClient: QueryClient,
  companyId: string,
  refreshAuth: () => Promise<void>
): Promise<boolean> {
  clearScopedQueries(queryClient)
  try {
    await refreshAuth()
  } catch (cause) {
    console.error('OwnershipTransferCard: authentication refresh failed', cause)
  }
  if (useStore.getState().activeCompanyId !== companyId) return true
  try {
    if (await reprojectAccess(companyId)) return true
  } catch (cause) {
    console.error('OwnershipTransferCard: access refresh failed', cause)
  }
  if (useStore.getState().activeCompanyId === companyId) {
    useStore.getState().setActiveCompany(null)
    useStore.getState().setNotice(m.settings_members_access_refresh_failed(), 'error')
  }
  return false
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
  const queryClient = useQueryClient()
  const available =
    user !== null &&
    mayTransfer &&
    permissionStatus === 'resolved' &&
    masquerade.kind === 'inactive'
  const userId = user?.id ?? null

  const query = useQuery(teamQueryOptions(scope, companyId, available && companyId !== null))
  const members = query.isSuccess ? query.data.ownershipCandidates : EMPTY_MEMBERS
  const candidates = useMemo(
    () => members.filter((member) => member.ownershipCandidate && member.userId !== userId),
    [members, userId]
  )
  const refresh = useCallback(async (): Promise<void> => {
    await query.refetch()
  }, [query])

  const [busy, setBusy] = useState(false)
  const [transferError, setTransferError] = useState<string | null>(null)
  const lock = useRef(false)
  const { mutateAsync: sendOwnershipTransfer } = useMutation(
    api.api.ownershipTransfers.store.mutationOptions()
  )

  const transfer = useCallback(
    async (targetUserId: string, confirmationId: string): Promise<void> => {
      if (!available || companyId === null || targetUserId === '' || lock.current) return
      lock.current = true
      setBusy(true)
      setTransferError(null)
      try {
        await sendOwnershipTransfer({
          params: { companyId },
          body: { toUserId: targetUserId, confirmationId },
        })
        if (await reconcileCallerAccess(queryClient, companyId, refreshAuth)) {
          useStore.getState().setNotice(m.ownership_transfer_success())
        }
      } catch (error) {
        const failure = readApiFailure(error)
        if (!failure) {
          console.error('OwnershipTransferCard: transfer response was not received', error)
        }
        if (isUnknownTeamMutationError(error)) {
          // A completed transfer removes this card when access refreshes.
          if (
            (await reconcileCallerAccess(queryClient, companyId, refreshAuth)) &&
            useStore.getState().activeCompanyId === companyId
          ) {
            useStore.getState().setNotice(m.ownership_transfer_uncertain(), 'warning')
          }
        } else {
          setTransferError(failure?.message ?? m.ownership_transfer_operation_failed())
        }
      } finally {
        lock.current = false
        setBusy(false)
      }
    },
    [companyId, available, refreshAuth, queryClient, sendOwnershipTransfer]
  )

  return {
    available,
    loading: query.isPending,
    directoryLoaded: query.isSuccess,
    candidates,
    busy,
    error: transferError ?? readDirectoryError(query.error),
    refresh,
    transfer,
  }
}
