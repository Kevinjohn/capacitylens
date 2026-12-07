import { useLayoutEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '@/api/queryClient'
import type { RouteMutation } from '@/api/queryClient'
import { m } from '@/i18n'
import { resolveRefusalMessage, teamAccessApi } from '@/account/teamAccessApi'
import type { TeamMember, TeamSnapshot } from '@/account/teamAccessApi'

interface MemberResourceLinkRequestsInput {
  companyId: string | null
  /** Requests a fresh directory read and returns its generation. */
  reload(): number
  /** Generation of the newest successful directory read. */
  acceptedReadGeneration: number
  /** Patches the shared team cache when no read is in flight; returns false if a reload is needed. */
  applyTeamPatch?: (updater: (current: TeamSnapshot) => TeamSnapshot) => boolean
}

type ResolveResourceStatusOptions = {
  expectedResourceId: string | null | undefined
  reconciled: boolean
}
function resolveResourceStatus({
  expectedResourceId,
  reconciled,
}: ResolveResourceStatusOptions): string {
  if (!reconciled) return ''
  return expectedResourceId === null
    ? m.settings_member_resource_remove_done()
    : m.settings_member_resource_update_done()
}

/** The generated link and unlink mutations, run through TanStack Query. */
// The page in the cache may no longer hold the member, such as after a page change while the
// request was in flight; the link the request started from then stands in for the cached one.
function buildLinkedResourceIds(
  current: TeamSnapshot,
  change: { userId: string; requestedFromResourceId: string | null; nextResourceId: string | null }
): string[] {
  const entry = current.members.find((item) => item.userId === change.userId)
  const previousResourceId = entry
    ? (entry.resourceLink?.resourceId ?? null)
    : change.requestedFromResourceId
  const linked = new Set(current.linkedResourceIds)
  if (previousResourceId !== null) linked.delete(previousResourceId)
  if (change.nextResourceId !== null) linked.add(change.nextResourceId)
  return [...linked]
}

interface ResourceLinkWrites {
  setMemberResourceLink: RouteMutation<'api.member_resource_link.update'>
  clearMemberResourceLink: RouteMutation<'api.member_resource_link.destroy'>
}

function requestResourceLinkChange(
  writes: ResourceLinkWrites,
  member: TeamMember,
  companyId: string,
  resourceId: string
) {
  if (resourceId !== '') {
    return teamAccessApi.setMemberResourceLink(writes.setMemberResourceLink, {
      companyId,
      userId: member.userId,
      resourceId,
      expectedRevision: member.resourceLink?.revision ?? null,
    })
  }
  if (member.resourceLink) {
    return teamAccessApi.clearMemberResourceLink(
      writes.clearMemberResourceLink,
      companyId,
      member.userId,
      member.resourceLink.revision
    )
  }
  return Promise.resolve({ kind: 'ok', value: true, status: 204 } as const)
}

interface MemberResourceLinkRequestState {
  sending: boolean
  /** Generation of the directory read this member's last finished change requested. */
  requiredReadGeneration: number
  error: string | null
  expectedResourceId: string | null | undefined
}

const IDLE_REQUEST: MemberResourceLinkRequestState = {
  sending: false,
  requiredReadGeneration: 0,
  error: null,
  expectedResourceId: undefined,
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
 * Resource-link requests for every member of the section, keyed by member id so a request outlives
 * its row and dialog: closing the dialog, collapsing the inactive group or a failed directory read
 * all unmount them. A request owns effects only while it is that member's newest in the same
 * company, so late replies cannot overwrite a newer choice or cross companies. A confirmed write
 * applies the server-returned link and revision directly to the shared team cache when no read is
 * in flight; otherwise (and on unknown, refused or failed writes) it stays pending until a
 * directory read requested after it is accepted. `statusMessage` announces success only once the
 * member shows the expected link.
 */
export function useMemberResourceLinkRequests({
  companyId,
  reload,
  acceptedReadGeneration,
  applyTeamPatch,
}: MemberResourceLinkRequestsInput): (member: TeamMember) => MemberResourceLinkRequest {
  const [requestScope, setRequestScope] = useState<{
    companyId: string | null
    requests: ReadonlyMap<string, MemberResourceLinkRequestState>
  }>(() => ({ companyId, requests: new Map() }))
  if (requestScope.companyId !== companyId) {
    setRequestScope({ companyId, requests: new Map() })
  }
  const linkChange = useMutation(api.api.memberResourceLink.update.mutationOptions())
  const unlink = useMutation(api.api.memberResourceLink.destroy.mutationOptions())
  const writes: ResourceLinkWrites = {
    setMemberResourceLink: linkChange.mutateAsync,
    clearMemberResourceLink: unlink.mutateAsync,
  }
  const latestRequestByMember = useRef(new Map<string, number>())
  const requestCount = useRef(0)
  const currentCompany = useRef(companyId)
  useLayoutEffect(() => {
    currentCompany.current = companyId
    latestRequestByMember.current.clear()
  }, [companyId])
  const update = (userId: string, patch: Partial<MemberResourceLinkRequestState>) => {
    setRequestScope((previous) => {
      if (previous.companyId !== companyId) return previous
      const request = previous.requests.get(userId) ?? IDLE_REQUEST
      return {
        companyId,
        requests: new Map(previous.requests).set(userId, { ...request, ...patch }),
      }
    })
  }

  const change = (member: TeamMember, resourceId: string) => {
    if (!companyId) return
    const activeCompanyId = companyId
    const { userId } = member
    const generation = ++requestCount.current
    latestRequestByMember.current.set(userId, generation)
    const isCurrent = () =>
      latestRequestByMember.current.get(userId) === generation &&
      currentCompany.current === activeCompanyId
    update(userId, { sending: true, error: null, expectedResourceId: undefined })
    void requestResourceLinkChange(writes, member, companyId, resourceId)
      .then((result) => {
        if (!isCurrent()) return
        if (result.kind === 'unknown') {
          update(userId, {
            sending: false,
            error: m.settings_member_resource_unknown(),
            requiredReadGeneration: reload(),
          })
          return
        }
        if (result.kind === 'rejected') {
          update(userId, {
            sending: false,
            error: resolveRefusalMessage(result, m.settings_member_resource_error()),
            requiredReadGeneration: reload(),
          })
          return
        }
        const expectedResourceId = resourceId === '' ? null : resourceId
        const nextLink = typeof result.value === 'object' ? result.value : null
        const patched =
          applyTeamPatch?.((current) => ({
            ...current,
            linkedResourceIds: buildLinkedResourceIds(current, {
              userId,
              requestedFromResourceId: member.resourceLink?.resourceId ?? null,
              nextResourceId: nextLink?.resourceId ?? null,
            }),
            members: current.members.map((item) => {
              if (item.userId !== userId) return item
              if (nextLink === null) return { ...item, resourceLink: null }
              const candidate = current.resourceCandidates.find(
                (entry) => entry.resourceId === nextLink.resourceId
              )
              return {
                ...item,
                resourceLink: {
                  resourceId: nextLink.resourceId,
                  revision: nextLink.revision,
                  resourceName: candidate?.label ?? null,
                  resourceStatus: 'active',
                },
              }
            }),
          })) ?? false
        update(userId, {
          sending: false,
          expectedResourceId,
          requiredReadGeneration: patched ? 0 : reload(),
        })
      })
      .catch((cause: unknown) => {
        console.warn('Resource link request failed', cause)
        if (isCurrent()) {
          update(userId, {
            sending: false,
            error: m.settings_member_resource_unknown(),
            requiredReadGeneration: reload(),
          })
        }
      })
  }

  return (member) => {
    const request = requestScope.requests.get(member.userId) ?? IDLE_REQUEST
    const pending = request.sending || acceptedReadGeneration < request.requiredReadGeneration
    const reconciled =
      !pending && (member.resourceLink?.resourceId ?? null) === request.expectedResourceId
    return {
      pending,
      error: request.error,
      statusMessage: resolveResourceStatus({
        expectedResourceId: request.expectedResourceId,
        reconciled,
      }),
      change: (resourceId) => change(member, resourceId),
      // A finished success is announced once; errors and unknown outcomes stay until the next
      // change. While the change is pending, keep it so a reopened dialog announces completion.
      clearStatus: () => {
        if (!pending) update(member.userId, { expectedResourceId: undefined })
      },
    }
  }
}
