import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { resetStoreWithCompany, jsonResponse } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'
import {
  confirmMemberAction,
  expectNotice,
  waitForMemberRow,
  mockApi,
  ownerAndEditor,
  makeRawMember,
  renderSection,
  saveRoleVia,
} from '@/test/MembersSectionTestKit'
import { makeTeamPageFields } from '@/test/teamPageFields'

interface RoleFailureCaseInput {
  status: number
  body: { errors: Array<{ message: string }> }
  expected: RegExp
  reconciles: boolean
}

const companyTransitionMocks = vi.hoisted(() => ({
  startMasquerade: vi.fn(async () => true),
}))

vi.mock('@/auth/companyTransition', () => ({
  startMasquerade: companyTransitionMocks.startMasquerade,
}))

beforeEach(async () => {
  companyTransitionMocks.startMasquerade.mockClear()
  await resetStoreWithCompany()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MembersSection — mutation failure reconciliation', () => {
  it('reports an authoritative reload failure after an unknown non-self mutation', async () => {
    let mutationSent = false
    vi.stubGlobal(
      'fetch',
      mockApi(ownerAndEditor, {
        'PUT /members/ed': () => {
          mutationSent = true
          return jsonResponse({ errors: [{ message: 'Unknown.' }] }, 503)
        },
        'GET /team': () =>
          mutationSent
            ? jsonResponse({ errors: [{ message: 'Reload failed.' }] }, 500)
            : jsonResponse({
                data: {
                  members: ownerAndEditor.map((member) => makeRawMember(member)),
                  ...makeTeamPageFields(ownerAndEditor.map((member) => makeRawMember(member))),
                  signInTrackingEnabled: false,
                  resourceCandidates: [],
                  invites: [],
                  admissionRequests: [],
                },
              }),
      })
    )
    renderSection()

    await saveRoleVia(userEvent.setup(), await waitForMemberRow(/ed@x\.io/), 'Viewer')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/Reload the page before retrying/i)
    expect(alert).not.toHaveTextContent(/company access was refreshed/i)
  })

  it('does not publish a role result after the active company switches mid-request', async () => {
    const nextCompanyId = 'acc_second'
    vi.stubGlobal(
      'fetch',
      mockApi(ownerAndEditor, {
        'PUT /members/ed': () => {
          useStore.setState({ activeCompanyId: nextCompanyId })
          return new Response(null, { status: 204 })
        },
      })
    )
    renderSection()

    await saveRoleVia(userEvent.setup(), await waitForMemberRow(/ed@x\.io/), 'Viewer')

    await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(nextCompanyId))
    expect(useStore.getState().notice).toBeNull()
  })
  it('does not publish an unknown reconcile whose member reread switches companies', async () => {
    const nextCompanyId = 'acc_second'
    let mutationSent = false
    vi.stubGlobal(
      'fetch',
      mockApi(ownerAndEditor, {
        'PUT /members/ed': () => {
          mutationSent = true
          return jsonResponse({}, 503)
        },
        'GET /team': () => {
          if (mutationSent) useStore.setState({ activeCompanyId: nextCompanyId })
          return jsonResponse({
            data: {
              members: ownerAndEditor.map((member) => makeRawMember(member)),
              ...makeTeamPageFields(ownerAndEditor.map((member) => makeRawMember(member))),
              signInTrackingEnabled: false,
              resourceCandidates: [],
              invites: [],
              admissionRequests: [],
            },
          })
        },
      })
    )
    renderSection()

    await saveRoleVia(userEvent.setup(), await waitForMemberRow(/ed@x\.io/), 'Viewer')

    await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(nextCompanyId))
    expect(useStore.getState().notice).toBeNull()
  })
  it.each([
    {
      status: 503,
      body: { errors: [{ message: 'Uncertain.' }] },
      expected: /unknown outcome/i,
      reconciles: true,
    },
    {
      status: 403,
      body: { errors: [{ message: 'Role forbidden.' }] },
      expected: /Role forbidden\./,
      reconciles: false,
    },
  ])(
    'handles a $status role-change response without claiming success',
    async ({ status, body, expected, reconciles }: RoleFailureCaseInput) => {
      let memberReads = 0
      vi.stubGlobal(
        'fetch',
        mockApi(ownerAndEditor, {
          'GET /team': () => {
            memberReads += 1
            return jsonResponse({
              data: {
                members: ownerAndEditor.map((member) => makeRawMember(member)),
                ...makeTeamPageFields(ownerAndEditor.map((member) => makeRawMember(member))),
                signInTrackingEnabled: false,
                resourceCandidates: [],
                invites: [],
                admissionRequests: [],
              },
            })
          },
          'PUT /members/ed': () => jsonResponse(body, status),
        })
      )
      renderSection()

      await saveRoleVia(userEvent.setup(), await waitForMemberRow(/ed@x\.io/), 'Viewer')

      if (reconciles) await expectNotice(expected)
      else expect(await screen.findByRole('alert')).toHaveTextContent(expected)
      expect(useStore.getState().notice?.message).not.toBe(m.settings_members_role_updated())
      expect(memberReads).toBe(reconciles ? 2 : 1)
    }
  )
  it('reconciles a 503 status change without claiming success', async () => {
    vi.stubGlobal(
      'fetch',
      mockApi(ownerAndEditor, {
        'PATCH /members/ed/status': () =>
          jsonResponse({ errors: [{ message: 'Uncertain.' }] }, 503),
      })
    )
    renderSection()

    await confirmMemberAction({
      user: userEvent.setup(),
      row: await waitForMemberRow(/ed@x\.io/),
      testId: 'member-suspend',
      confirmationName: /suspend/i,
    })

    await expectNotice(/unknown outcome.*reloaded/i)
    expect(useStore.getState().notice?.message).not.toBe(m.settings_members_status_changed())
  })

  it('includes transport detail when a status change throws', async () => {
    vi.stubGlobal(
      'fetch',
      mockApi(ownerAndEditor, {
        'PATCH /members/ed/status': () => Promise.reject(new Error('status connection lost')),
      })
    )
    renderSection()

    await confirmMemberAction({
      user: userEvent.setup(),
      row: await waitForMemberRow(/ed@x\.io/),
      testId: 'member-suspend',
      confirmationName: /suspend/i,
    })

    await expectNotice(/unknown outcome.*status connection lost.*reloaded/i)
  })
})
