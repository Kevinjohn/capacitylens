import { describe, expect, it } from 'vitest'
import type { TeamInvitation } from '@/account/teamAccessApi'
import {
  buildMemberDirectoryPresentation,
  sortInvitationsForPresentation,
} from './buildMemberDirectoryPresentation'

describe('member directory presentation', () => {
  it('takes the reader role from the server and the grant from permissions', () => {
    const result = buildMemberDirectoryPresentation(['invitations:manage'], 'admin')
    expect(result.myRole).toBe('admin')
    expect(result.mayManageInvites).toBe(true)
    expect(result.mayManageSignInTracking).toBe(false)
    expect(result.roleOptions.map(({ value }) => value)).not.toContain('owner')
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
