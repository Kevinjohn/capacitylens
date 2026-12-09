import { describe, expect, it } from 'vitest'
import { buildMemberDirectoryPresentation } from './buildMemberDirectoryPresentation'

describe('member directory presentation', () => {
  it('takes the reader role from the server and the grant from permissions', () => {
    const result = buildMemberDirectoryPresentation(['invitations:manage'], 'admin')
    expect(result.myRole).toBe('admin')
    expect(result.mayManageInvites).toBe(true)
    expect(result.mayManageSignInTracking).toBe(false)
    expect(result.roleOptions.map(({ value }) => value)).not.toContain('owner')
  })
})
