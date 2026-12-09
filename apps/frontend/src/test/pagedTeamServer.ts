import { jsonResponse } from '@/test/fixtures'
import { fakeApiFetch, makeRawMember } from '@/test/MembersSectionTestKit'
import type { ApiFetchMock, RawMember } from '@/test/MembersSectionTestKit'
import { pageInvitationList, pageMemberList } from '@/test/teamPageFields'

/** Builds `count` active editors named `Editor 01` onwards, in the order the server sorts them. */
export function makeEditors(count: number): RawMember[] {
  return Array.from({ length: count }, (_, index) => {
    const label = String(index + 1).padStart(2, '0')
    return {
      userId: `editor-${label}`,
      role: 'editor',
      name: `Editor ${label}`,
      email: `editor${label}@wayne.test`,
    }
  })
}

/**
 * A fake Team & access server that lists members as the backend does: the active and the
 * suspended lists each paged 25 at a time and searched by name or email without case, a page past
 * the end answered with the last page. Status changes move a member between the lists. Nobody is
 * waiting for admission.
 */
export function makePagedTeamServer(initial: RawMember[]): ApiFetchMock {
  const members = initial.map((member) => makeRawMember(member))
  return fakeApiFetch(
    (path, request) => {
      const url = new URL(path, 'http://localhost')
      const statusMatch = /\/members\/([^/]+)\/status$/.exec(url.pathname)
      if (request.method === 'PATCH' && statusMatch) {
        const target = members.find((member) => member.userId === statusMatch[1])
        if (target) {
          target.status = (JSON.parse(String(request.body)) as RawMember).status ?? 'active'
        }
        return new Response(null, { status: 204 })
      }
      if (request.method !== 'GET') return new Response(null, { status: 204 })
      if (url.pathname.endsWith('/members')) {
        return jsonResponse(pageMemberList(members, url.searchParams))
      }
      if (url.pathname.endsWith('/invitations')) {
        return jsonResponse(pageInvitationList([], url.searchParams))
      }
      if (url.pathname.endsWith('/admission/requests')) {
        return jsonResponse({ data: [], metadata: { nextCursor: null } })
      }
      if (!url.pathname.endsWith('/team')) return new Response(null, { status: 204 })
      return jsonResponse({
        data: {
          viewerRole: 'owner',
          linkedResourceIds: [],
          ownershipCandidates: members.filter((member) => member.ownershipCandidate === true),
          signInTrackingEnabled: false,
          resourceCandidates: [],
        },
      })
    },
    { memberLists: false }
  )
}

/** Lists the query string of every read of the `status` member list the fake served, in order. */
export function readMemberListQueries(
  fetchMock: ApiFetchMock,
  status: 'active' | 'suspended'
): URLSearchParams[] {
  return fetchMock.requests
    .filter(
      (request) =>
        request.method === 'GET' &&
        request.url.pathname.endsWith('/members') &&
        request.url.searchParams.get('status') === status
    )
    .map((request) => request.url.searchParams)
}
