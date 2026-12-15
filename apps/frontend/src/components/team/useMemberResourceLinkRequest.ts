import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '@/api/queryClient'
import { readApiFailure } from '@/api/productHttpError'
import { m } from '@/i18n'
import type { TeamMember } from '@/account/teamAccessTypes'
import { isUnknownTeamMutationError } from './useTeamDirectory'

interface MemberResourceLinkRequestsInput {
  companyId: string | null
  reload(): Promise<boolean>
}

interface MemberResourceLinkState {
  pending: boolean
  error: string | null
  statusMessage: string
}

const IDLE_STATE: MemberResourceLinkState = {
  pending: false,
  error: null,
  statusMessage: '',
}

/** One member's resource-link request as the row and dialog see it. */
export interface MemberResourceLinkRequest {
  pending: boolean
  error: string | null
  statusMessage: string
  change(resourceId: string): void
  clearStatus(): void
}

/**
 * Manages per-member resource-link mutations through TanStack Query. State is keyed by member id
 * so an in-flight update or error survives closing and reopening the dialog, and stays pending
 * while the directory refetches.
 */
export function useMemberResourceLinkRequests({
  companyId,
  reload,
}: MemberResourceLinkRequestsInput): (member: TeamMember) => MemberResourceLinkRequest {
  const [scope, setScope] = useState<{
    companyId: string | null
    byMember: ReadonlyMap<string, MemberResourceLinkState>
  }>(() => ({ companyId, byMember: new Map() }))
  if (scope.companyId !== companyId) {
    setScope({ companyId, byMember: new Map() })
  }

  const linkChange = useMutation(api.api.memberResourceLink.update.mutationOptions())
  const unlink = useMutation(api.api.memberResourceLink.destroy.mutationOptions())

  const update = (userId: string, patch: Partial<MemberResourceLinkState>) => {
    setScope((previous) => {
      if (previous.companyId !== companyId) return previous
      const current = previous.byMember.get(userId) ?? IDLE_STATE
      return {
        companyId,
        byMember: new Map(previous.byMember).set(userId, { ...current, ...patch }),
      }
    })
  }

  const change = (member: TeamMember, resourceId: string) => {
    if (!companyId) return
    const { userId } = member
    update(userId, { pending: true, error: null, statusMessage: '' })

    const send =
      resourceId !== ''
        ? linkChange.mutateAsync({
            params: { companyId, userId },
            body: { resourceId, expectedRevision: member.resourceLink?.revision ?? null },
          })
        : member.resourceLink
          ? unlink.mutateAsync({
              params: { companyId, userId },
              body: { expectedRevision: member.resourceLink.revision },
            })
          : Promise.resolve()

    void send
      .then(async () => {
        const reloaded = await reload()
        update(userId, {
          pending: false,
          statusMessage: reloaded
            ? resourceId === ''
              ? m.settings_member_resource_remove_done()
              : m.settings_member_resource_update_done()
            : '',
        })
      })
      .catch(async (error: unknown) => {
        const failure = readApiFailure(error)
        const unknown = isUnknownTeamMutationError(error, { conflictUnknown: true })
        if (!failure) console.warn('Resource link request failed', error)
        await reload()
        update(userId, {
          pending: false,
          error: unknown
            ? m.settings_member_resource_unknown()
            : (failure?.message ?? m.settings_member_resource_error()),
        })
      })
  }

  return (member) => {
    const state = scope.byMember.get(member.userId) ?? IDLE_STATE
    return {
      pending: state.pending,
      error: state.error,
      statusMessage: state.statusMessage,
      change: (resourceId) => change(member, resourceId),
      clearStatus: () => {
        if (!state.pending) update(member.userId, { statusMessage: '' })
      },
    }
  }
}
