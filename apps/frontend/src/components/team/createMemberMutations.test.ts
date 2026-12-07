import { afterEach, describe, expect, it, vi } from 'vitest'
import { m } from '@/i18n'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { TeamMember, TeamSnapshot } from '@/account/teamAccessApi'
import { createMemberMutations } from './createMemberMutations'
import type { MemberMutationDependencies } from './createMemberMutations'
import { withTeamPageFields } from '@/test/teamPageFields'

function makeMember(overrides: Partial<TeamMember> & { userId: string }): TeamMember {
  return {
    role: 'editor',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    name: null,
    email: `${overrides.userId}@example.test`,
    signInConfirmed: true,
    isSelf: false,
    ownershipCandidate: false,
    needsApproval: false,
    manage: true,
    mayMasquerade: true,
    resourceLink: null,
    ...overrides,
  }
}

function makeSnapshot(overrides: Partial<TeamSnapshot> = {}): TeamSnapshot {
  return withTeamPageFields({
    members: [
      makeMember({
        userId: 'owner',
        role: 'owner',
        isSelf: true,
        manage: false,
        signInConfirmed: true,
      }),
      makeMember({ userId: 'ed', role: 'editor', signInConfirmed: false }),
    ],
    signInTrackingEnabled: true,
    resourceCandidates: [],
    invites: [],
    admissionRequests: [],
    ...overrides,
  })
}

const unusedMutation = () => {
  throw new Error('Unexpected mutation call')
}

function setupMutations(
  overrides: Partial<Pick<MemberMutationDependencies, 'applyTeamPatch' | 'isActiveCompany'>> = {}
) {
  const fail = vi.fn()
  const setNotice = vi.fn()
  const reload = vi.fn()
  const reconcileUnknownMutation = vi.fn(async () => {})
  const setMemberSignInTracking =
    vi.fn() as unknown as MemberMutationDependencies['setMemberSignInTracking']
  const mutations = createMemberMutations({
    withMemberAction: async (body) => body('company-1'),
    isActiveCompany: overrides.isActiveCompany ?? (() => true),
    fail,
    setNotice,
    reload,
    reconcileUnknownMutation,
    ...(overrides.applyTeamPatch ? { applyTeamPatch: overrides.applyTeamPatch } : {}),
    revokeMemberSessions: unusedMutation,
    setMemberSignInTracking,
    changeMemberRole: unusedMutation,
    changeMemberStatus: unusedMutation,
    decideAdmission: unusedMutation,
  })
  return { mutations, fail, setNotice, reload, setMemberSignInTracking }
}

describe('createMemberMutations — changeSignInTracking', () => {
  afterEach(() => vi.restoreAllMocks())

  it('patches signInTrackingEnabled to false and clears signInConfirmed in-place without reloading when disabled', async () => {
    let snapshot = makeSnapshot()
    const applyTeamPatch = vi.fn((updater: (current: TeamSnapshot) => TeamSnapshot) => {
      snapshot = updater(snapshot)
      return true
    })
    const spy = vi.spyOn(teamAccessApi, 'setMemberSignInTracking').mockResolvedValueOnce({
      kind: 'ok',
      status: 200,
      value: false,
    })
    const { mutations, setNotice, reload, setMemberSignInTracking } = setupMutations({
      applyTeamPatch,
    })

    await mutations.changeSignInTracking(false)

    expect(spy).toHaveBeenCalledWith(setMemberSignInTracking, {
      companyId: 'company-1',
      enabled: false,
    })
    expect(setNotice).toHaveBeenCalledWith(m.settings_members_sign_in_tracking_disabled())
    expect(applyTeamPatch).toHaveBeenCalledOnce()
    expect(snapshot.signInTrackingEnabled).toBe(false)
    expect(snapshot.members.map((member) => member.signInConfirmed)).toEqual([null, null])
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads instead of patching in-place when sign-in tracking is enabled', async () => {
    const applyTeamPatch = vi.fn(() => true)
    const spy = vi.spyOn(teamAccessApi, 'setMemberSignInTracking').mockResolvedValueOnce({
      kind: 'ok',
      status: 200,
      value: true,
    })
    const { mutations, setNotice, reload, setMemberSignInTracking } = setupMutations({
      applyTeamPatch,
    })

    await mutations.changeSignInTracking(true)

    expect(spy).toHaveBeenCalledWith(setMemberSignInTracking, {
      companyId: 'company-1',
      enabled: true,
    })
    expect(setNotice).toHaveBeenCalledWith(m.settings_members_sign_in_tracking_enabled())
    expect(applyTeamPatch).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('falls back to reload when applyTeamPatch declines the disable patch', async () => {
    const applyTeamPatch = vi.fn(() => false)
    vi.spyOn(teamAccessApi, 'setMemberSignInTracking').mockResolvedValueOnce({
      kind: 'ok',
      status: 200,
      value: false,
    })
    const { mutations, setNotice, reload } = setupMutations({ applyTeamPatch })

    await mutations.changeSignInTracking(false)

    expect(setNotice).toHaveBeenCalledWith(m.settings_members_sign_in_tracking_disabled())
    expect(applyTeamPatch).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledOnce()
  })
})
