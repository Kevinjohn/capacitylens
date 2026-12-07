import { jsonResponse } from '@/test/fixtures'
import { fakeApiFetch, makeRawMember } from '@/test/MembersSectionTestKit'
import type { ApiFetchMock, RawMember } from '@/test/MembersSectionTestKit'

const PAGE_SIZE = 25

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

function readPage(value: string | null): number {
  return value === null ? 1 : Number(value)
}

/**
 * A fake Team & access server that pages and searches members as the backend does: active and
 * inactive sections of 25, name or email search without case, and a page past the end answered
 * with the last page. Status changes move a member between sections.
 */
export function makePagedTeamServer(initial: RawMember[]): ApiFetchMock {
  const members = initial.map((member) => makeRawMember(member))
  return fakeApiFetch((path, request) => {
    const url = new URL(path, 'http://localhost')
    const statusMatch = /\/members\/([^/]+)\/status$/.exec(url.pathname)
    if (request.method === 'PATCH' && statusMatch) {
      const target = members.find((member) => member.userId === statusMatch[1])
      if (target) target.status = (JSON.parse(String(request.body)) as RawMember).status ?? 'active'
      return new Response(null, { status: 204 })
    }
    if (request.method !== 'GET' || !url.pathname.endsWith('/team')) {
      return new Response(null, { status: 204 })
    }
    const search = (url.searchParams.get('search') ?? '').toLowerCase()
    const matching = members.filter(
      (member) =>
        search === '' ||
        (member.name ?? '').toLowerCase().includes(search) ||
        (member.email ?? '').toLowerCase().includes(search)
    )
    const section = (rows: RawMember[], requested: number) => {
      const lastPage = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
      const currentPage = Math.min(requested, lastPage)
      return {
        rows: rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
        page: { currentPage, perPage: PAGE_SIZE, total: rows.length },
      }
    }
    const active = section(
      matching.filter((member) => member.status === 'active'),
      readPage(url.searchParams.get('activePage'))
    )
    const inactive = section(
      matching.filter((member) => member.status !== 'active'),
      readPage(url.searchParams.get('inactivePage'))
    )
    return jsonResponse({
      data: {
        members: [...active.rows, ...inactive.rows],
        memberPages: { active: active.page, inactive: inactive.page },
        viewerRole: 'owner',
        linkedResourceIds: [],
        ownershipCandidates: members.filter((member) => member.ownershipCandidate === true),
        signInTrackingEnabled: false,
        resourceCandidates: [],
        invites: [],
        admissionRequests: [],
      },
    })
  })
}

/** Lists the query string of every Team & access read the fake served, in order. */
export function readTeamQueries(fetchMock: ApiFetchMock): URLSearchParams[] {
  return fetchMock.requests
    .filter((request) => request.method === 'GET' && request.path.split('?')[0]?.endsWith('/team'))
    .map((request) => new URL(request.path, 'http://localhost').searchParams)
}
