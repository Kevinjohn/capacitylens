import { describe, expect, it } from 'vitest'
import type { TeamInvitation, TeamMember } from '@/account/teamAccessApi'
import {
  buildMemberDirectoryPresentation,
  sortInvitationsForPresentation,
} from './buildMemberDirectoryPresentation'

function member({
  userId,
  role,
  name,
  status = 'active',
}: {
  userId: string
  role: TeamMember['role']
  name: string
  status?: TeamMember['status']
}) {
  return { userId, role, name, status } as TeamMember
}

describe('member directory presentation', () => {
  it('splits a server page into active and inactive rows in the order the server sent', () => {
    const result = buildMemberDirectoryPresentation(
      [
        member({ userId: 'owner', role: 'owner', name: 'Lucius Fox' }),
        member({ userId: 'viewer', role: 'viewer', name: 'Bruce Wayne' }),
        member({
          userId: 'inactive-viewer',
          role: 'viewer',
          name: 'Diana Prince',
          status: 'suspended',
        }),
        member({ userId: 'admin', role: 'admin', name: 'Alfred Pennyworth' }),
      ],
      [],
      'admin'
    )

    expect(result.activeMembers?.map(({ userId }) => userId)).toEqual(['owner', 'viewer', 'admin'])
    expect(result.inactiveMembers.map(({ userId }) => userId)).toEqual(['inactive-viewer'])
  })

  it('takes the reader role from the server, not from a row on the page', () => {
    const offPage = buildMemberDirectoryPresentation(
      [member({ userId: 'viewer', role: 'viewer', name: 'Bruce Wayne' })],
      [],
      'admin'
    )
    expect(offPage.myRole).toBe('admin')
    expect(buildMemberDirectoryPresentation(null, [], undefined).activeMembers).toBeNull()
  })

  it('orders invitations by role, email, creation time, then id', () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    const invitations = [
      {
        id: 'viewer',
        role: 'viewer',
        preauthEmail: 'a@example.com',
        createdAt: '2026-01-01',
        expiresAt,
      },
      {
        id: 'admin-b',
        role: 'admin',
        preauthEmail: 'same@example.com',
        createdAt: '2026-01-01',
        expiresAt,
      },
      {
        id: 'admin-a',
        role: 'admin',
        preauthEmail: 'same@example.com',
        createdAt: '2026-01-01',
        expiresAt,
      },
      {
        id: 'editor',
        role: 'editor',
        preauthEmail: 'editor@example.com',
        createdAt: '2026-01-01',
        expiresAt,
      },
    ] satisfies TeamInvitation[]

    expect(sortInvitationsForPresentation(invitations).map(({ id }) => id)).toEqual([
      'admin-a',
      'admin-b',
      'editor',
      'viewer',
    ])
  })
})
