import type { Role } from '@capacitylens/shared/domain/access'
import { jsonResponse } from '@/test/fixtures'
import type { FetchRequest } from '@/test/fetchRequests'

interface PageableMember {
  userId: string
  role: Role
  status?: string
  name?: string | null
  email?: string | null
  isSelf?: boolean
  ownershipCandidate?: boolean
  resourceLink?: { resourceId: string } | null
}

/** Answers one normalised request, given its encoded path and query, with a fresh Response. */
type FakeHandler = (path: string, request: FetchRequest) => Response | Promise<Response>

const MEMBER_PAGE_SIZE = 25
const MEMBER_LIST_PATH = /\/companies\/[^/]+\/members$/

/**
 * Builds the company-wide fields a Team & access read holds for `members`, as the server would:
 * the reader's role (the self row's, else Owner), every linked resource and every ownership
 * candidate. A fake Team answer may also carry `members`, which the member list fake pages.
 */
export function makeTeamPageFields<Member extends PageableMember>(
  members: readonly Member[],
  viewerRole?: Role
) {
  return {
    viewerRole: viewerRole ?? members.find((member) => member.isSelf)?.role ?? 'owner',
    linkedResourceIds: members.flatMap((member) =>
      member.resourceLink ? [member.resourceLink.resourceId] : []
    ),
    ownershipCandidates: members.filter((member) => member.ownershipCandidate === true),
  }
}

/** Adds {@link makeTeamPageFields} to a Team & access read; the read's own fields win. */
export function withTeamPageFields<Payload extends { members: readonly PageableMember[] }>(
  payload: Payload
) {
  return { ...makeTeamPageFields<Payload['members'][number]>(payload.members), ...payload }
}

/**
 * Pages `members` as the members list does: the asked status, a name or email search without case,
 * 25 a page and a page past the end answered with the last page.
 */
export function pageMemberList(members: readonly PageableMember[], query: URLSearchParams) {
  const status = query.get('status') ?? 'active'
  const search = (query.get('search') ?? '').toLowerCase()
  const rows = members.filter(
    (member) =>
      (member.status ?? 'active') === status &&
      (search === '' ||
        (member.name ?? '').toLowerCase().includes(search) ||
        (member.email ?? '').toLowerCase().includes(search))
  )
  const lastPage = Math.max(1, Math.ceil(rows.length / MEMBER_PAGE_SIZE))
  const currentPage = Math.min(Number(query.get('page') ?? '1'), lastPage)
  return {
    data: rows.slice((currentPage - 1) * MEMBER_PAGE_SIZE, currentPage * MEMBER_PAGE_SIZE),
    metadata: { currentPage, perPage: MEMBER_PAGE_SIZE, total: rows.length, lastPage },
  }
}

interface PageableInvitation {
  preauthEmail: string
}

/**
 * Pages `invitations`, given in the order the server sorts them, as the invitations list does: an
 * email search without case, 25 a page and a page past the end answered with the last page.
 */
export function pageInvitationList<Invitation extends PageableInvitation>(
  invitations: readonly Invitation[],
  query: URLSearchParams
) {
  const search = (query.get('search') ?? '').toLowerCase()
  const rows = invitations.filter((invitation) =>
    invitation.preauthEmail.toLowerCase().includes(search)
  )
  const lastPage = Math.max(1, Math.ceil(rows.length / MEMBER_PAGE_SIZE))
  const currentPage = Math.min(Number(query.get('page') ?? '1'), lastPage)
  return {
    data: rows.slice((currentPage - 1) * MEMBER_PAGE_SIZE, currentPage * MEMBER_PAGE_SIZE),
    metadata: { currentPage, perPage: MEMBER_PAGE_SIZE, total: rows.length, lastPage },
  }
}

const TEAM_PATH = /\/companies\/[^/]+\/team$/

/**
 * Lets a fake server describe the member directory once, in its Team & access answer. The Team
 * read sends its two member list reads right after the Team request, so each list read is paged
 * by {@link pageMemberList} from the `members` of the last Team answer for that company, and a
 * refused Team answer refuses the list too. The handler sees one Team request per read and no
 * list reads, unless no Team answer is known yet.
 */
export function withMemberLists(handler: FakeHandler): FakeHandler {
  const teamAnswers = new Map<string, Promise<Response>>()
  return async (path, request) => {
    const { pathname } = request.url
    if (request.method === 'GET' && TEAM_PATH.test(pathname)) {
      const answer = Promise.resolve(handler(path, request))
      // Kept unread, so each list read takes its own copy of the body.
      const kept = answer.then((response) => response.clone())
      teamAnswers.set(pathname.replace(/\/team$/, ''), kept)
      return answer
    }
    const kept = teamAnswers.get(pathname.replace(/\/members$/, ''))
    if (request.method !== 'GET' || !MEMBER_LIST_PATH.test(pathname) || !kept) {
      return handler(path, request)
    }
    const keptTeam = await kept
    const team = keptTeam.clone()
    if (!team.ok || team.status === 204) return team
    const body = (await team.json()) as { data?: { members?: PageableMember[] } }
    return jsonResponse(pageMemberList(body.data?.members ?? [], request.url.searchParams))
  }
}
