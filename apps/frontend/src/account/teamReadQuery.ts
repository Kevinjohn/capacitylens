import type { TeamMemberQuery } from './teamAccessTypes'

/** The first page of each member section with no search: the read every other reader shares. */
export const DEFAULT_TEAM_MEMBER_QUERY: Readonly<TeamMemberQuery> = Object.freeze({
  search: '',
  activePage: 1,
  inactivePage: 1,
})

/**
 * Builds the query string for a member page and search, leaving out each default so the default
 * read keeps its plain URL and query key. Pure.
 */
export function buildTeamReadQuery(memberQuery: TeamMemberQuery = DEFAULT_TEAM_MEMBER_QUERY) {
  const search = memberQuery.search.trim()
  return {
    ...(search === '' ? {} : { search }),
    ...(memberQuery.activePage > 1 ? { activePage: memberQuery.activePage } : {}),
    ...(memberQuery.inactivePage > 1 ? { inactivePage: memberQuery.inactivePage } : {}),
  }
}
