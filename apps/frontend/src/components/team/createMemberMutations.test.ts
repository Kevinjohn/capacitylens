import { afterEach, describe, expect, it, vi } from 'vitest'
import { m } from '@/i18n'
import { teamAccessApi } from '@/account/teamAccessApi'
import { createMemberMutations } from './createMemberMutations'
import type { MemberMutationDependencies } from './createMemberMutations'

const unusedMutation = () => {
  throw new Error('Unexpected mutation call')
}

function setupMutations() {
  const fail = vi.fn()
  const setNotice = vi.fn()
  const reload = vi.fn()
  const reconcileUnknownMutation = vi.fn(async () => {})
  const setMemberSignInTracking =
    vi.fn() as unknown as MemberMutationDependencies['setMemberSignInTracking']
  const mutations = createMemberMutations({
    withMemberAction: async (body) => body('company-1'),
    isActiveCompany: () => true,
    fail,
    setNotice,
    reload,
    reconcileUnknownMutation,
    revokeMemberSessions: unusedMutation,
    setMemberSignInTracking,
    changeMemberRole: unusedMutation,
    changeMemberStatus: unusedMutation,
    decideAdmission: unusedMutation,
  })
  return { mutations, setNotice, reload, setMemberSignInTracking }
}

describe('createMemberMutations — changeSignInTracking', () => {
  afterEach(() => vi.restoreAllMocks())

  it.each([
    [false, m.settings_members_sign_in_tracking_disabled()],
    [true, m.settings_members_sign_in_tracking_enabled()],
  ])('announces tracking set to %s and reads the directory again', async (enabled, notice) => {
    const spy = vi
      .spyOn(teamAccessApi, 'setMemberSignInTracking')
      .mockResolvedValueOnce({ kind: 'ok', status: 200, value: enabled })
    const { mutations, setNotice, reload, setMemberSignInTracking } = setupMutations()

    await mutations.changeSignInTracking(enabled)

    expect(spy).toHaveBeenCalledWith(setMemberSignInTracking, { companyId: 'company-1', enabled })
    expect(setNotice).toHaveBeenCalledWith(notice)
    expect(reload).toHaveBeenCalledOnce()
  })
})
