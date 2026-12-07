import type { Role } from '@capacitylens/shared/domain/access'

interface PageableMember {
  userId: string
  role: Role
  status?: string
  isSelf?: boolean
  ownershipCandidate?: boolean
  resourceLink?: { resourceId: string } | null
}

/**
 * Builds the paging fields the Team & access read sends beside `members`, as the server would for
 * a directory that fits on one page: section totals, the reader's role (the self row's, else
 * Owner), every linked resource and every ownership candidate.
 */
export function makeTeamPageFields<Member extends PageableMember>(
  members: readonly Member[],
  viewerRole?: Role
) {
  const activeCount = members.filter((member) => (member.status ?? 'active') === 'active').length
  return {
    memberPages: {
      active: { currentPage: 1, perPage: 25, total: activeCount },
      inactive: { currentPage: 1, perPage: 25, total: members.length - activeCount },
    },
    viewerRole: viewerRole ?? members.find((member) => member.isSelf)?.role ?? 'owner',
    linkedResourceIds: members.flatMap((member) =>
      member.resourceLink ? [member.resourceLink.resourceId] : []
    ),
    ownershipCandidates: members.filter((member) => member.ownershipCandidate === true),
  }
}

/** Adds {@link makeTeamPageFields} to a Team & access payload; the payload's own fields win. */
export function withTeamPageFields<Payload extends { members: readonly PageableMember[] }>(
  payload: Payload
) {
  return { ...makeTeamPageFields<Payload['members'][number]>(payload.members), ...payload }
}
