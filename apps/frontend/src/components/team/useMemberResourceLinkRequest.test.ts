import { createElement } from 'react'
import type { ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { TeamMember } from '@/account/teamAccessApi'
import { useMemberResourceLinkRequests } from './useMemberResourceLinkRequest'

const member: TeamMember = {
  userId: 'ed',
  role: 'editor',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  name: 'Clark Kent',
  email: 'ed@x.io',
  signInConfirmed: null,
  isSelf: false,
  ownershipCandidate: false,
  needsApproval: false,
  manage: true,
  mayMasquerade: true,
  resourceLink: null,
}

const queryClient = new QueryClient()
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: queryClient }, children)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useMemberResourceLinkRequest', () => {
  it('ignores a response that arrives after the company changed', async () => {
    let settle: (
      value: Awaited<ReturnType<typeof teamAccessApi.setMemberResourceLink>>
    ) => void = () => {}
    vi.spyOn(teamAccessApi, 'setMemberResourceLink').mockReturnValue(
      new Promise((resolve) => {
        settle = resolve
      })
    )
    const reload = vi.fn(() => 1)
    const { result, rerender } = renderHook(
      ({ companyId }) =>
        useMemberResourceLinkRequests({
          companyId,
          reload,
          acceptedReadGeneration: 0,
        })(member),
      { initialProps: { companyId: 'a-studio' as string | null }, wrapper }
    )

    act(() => result.current.change('r-bruce'))
    expect(result.current.pending).toBe(true)
    rerender({ companyId: 'a-loft' })
    expect(result.current.pending).toBe(false)
    await act(async () => {
      settle({ kind: 'unknown', status: 409, message: 'The operation may have completed.' })
      await Promise.resolve()
    })

    expect(result.current.error).toBeNull()
    expect(reload).not.toHaveBeenCalled()
  })

  it('reports an uncertain outcome and stays pending until its requested read is accepted', async () => {
    vi.spyOn(teamAccessApi, 'setMemberResourceLink').mockResolvedValue({
      kind: 'unknown',
      status: 409,
      message: 'The operation may have completed.',
    })
    const reload = vi.fn(() => 3)
    const { result, rerender } = renderHook(
      ({ acceptedReadGeneration }) =>
        useMemberResourceLinkRequests({
          companyId: 'a-studio',
          reload,
          acceptedReadGeneration,
        })(member),
      { initialProps: { acceptedReadGeneration: 1 }, wrapper }
    )

    await act(async () => {
      result.current.change('r-bruce')
      await Promise.resolve()
    })

    expect(result.current.error).not.toBeNull()
    expect(reload).toHaveBeenCalledOnce()
    expect(result.current.pending).toBe(true)
    rerender({ acceptedReadGeneration: 2 })
    expect(result.current.pending).toBe(true)
    rerender({ acceptedReadGeneration: 3 })
    expect(result.current.pending).toBe(false)
  })
})
