import type { ReactNode } from 'react'
import { TeamMemberQueryContext, useMemberQueryState } from './teamMemberQuery'

/**
 * Holds the member page and search for every Team & access reader, so the directory, admission
 * requests and ownership transfer keep sharing one read. Mount it keyed by user, company and
 * view-as generation so each scope starts on the first page with no search.
 */
export function TeamMemberQueryProvider({ children }: { children: ReactNode }) {
  const controls = useMemberQueryState()
  return (
    <TeamMemberQueryContext.Provider value={controls}>{children}</TeamMemberQueryContext.Provider>
  )
}
