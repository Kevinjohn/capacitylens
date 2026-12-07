import { MEMBERSHIP_STATUSES } from '@capacitylens/shared/account/types'
import type { MembershipStatus } from '@capacitylens/shared/account/types'
import type { MemberListQuery, TeamMemberQuery } from './teamAccessTypes'

const FIRST_PAGE: Readonly<MemberListQuery> = Object.freeze({ search: '', page: 1 })

/** The first page of each member list with no search: the read every other reader shares. */
export const DEFAULT_TEAM_MEMBER_QUERY: TeamMemberQuery = Object.freeze({
  active: FIRST_PAGE,
  suspended: FIRST_PAGE,
})

// The search and page that differ from the first page with no search.
function describeListQuery({ search, page }: MemberListQuery) {
  const trimmed = search.trim()
  return { ...(trimmed === '' ? {} : { search: trimmed }), ...(page > 1 ? { page } : {}) }
}

/** Builds one member list's query string, leaving out each default. Pure. */
export function buildMemberListQuery(status: MembershipStatus, listQuery: MemberListQuery) {
  return { status, ...describeListQuery(listQuery) }
}

/**
 * Describes each member list's page and search that differ from the default, so the default read
 * keeps its plain query key. Pure.
 */
export function describeTeamMemberQuery(memberQuery: TeamMemberQuery = DEFAULT_TEAM_MEMBER_QUERY) {
  const described: Partial<Record<MembershipStatus, ReturnType<typeof describeListQuery>>> = {}
  for (const status of MEMBERSHIP_STATUSES) {
    const query = describeListQuery(memberQuery[status])
    if (Object.keys(query).length > 0) described[status] = query
  }
  return described
}
