import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import type { AdmissionQueueStatus } from '@capacitylens/shared/account/types'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { AdmissionRequest } from '@/account/teamAccessApi'
import { AdmissionRequestsPanel } from './AdmissionRequestsPanel'

type ListResult = Awaited<ReturnType<typeof teamAccessApi.listAdmissionRequests>>

const request = (
  userId: string,
  email: string,
  approval: AdmissionQueueStatus = 'pending'
): AdmissionRequest => ({ userId, email, requestedAt: null, invitedRole: 'viewer', approval })

const page = (requests: AdmissionRequest[], nextCursor: string | null = null): ListResult => ({
  kind: 'ok',
  status: 200,
  value: { requests, nextCursor },
})

afterEach(() => vi.restoreAllMocks())

describe('AdmissionRequestsPanel', () => {
  it('shows empty state when nobody is waiting for approval', async () => {
    vi.spyOn(teamAccessApi, 'listAdmissionRequests').mockResolvedValue(page([]))

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByText('Nobody is waiting for approval.')).toBeInTheDocument()
  })

  it('surfaces a read error and allows retry', async () => {
    let failedOnce = false
    const spy = vi
      .spyOn(teamAccessApi, 'listAdmissionRequests')
      .mockImplementation(async ({ status }) => {
        if (status === 'pending' && !failedOnce) {
          failedOnce = true
          return { kind: 'rejected', status: 503, message: 'Unavailable' }
        }
        return status === 'pending' ? page([request('u1', 'diana.prince@example.com')]) : page([])
      })

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByTestId('admission-request')).toHaveTextContent(
      'diana.prince@example.com'
    )
    expect(spy).toHaveBeenCalled()
  })

  it('lists pending requests and approves a request', async () => {
    const pending = request('u1', 'diana.prince@example.com')
    vi.spyOn(teamAccessApi, 'listAdmissionRequests').mockImplementation(async ({ status }) =>
      status === 'pending' ? page([pending]) : page([])
    )
    const decide = vi
      .spyOn(teamAccessApi, 'decideAdmission')
      .mockResolvedValue({ kind: 'ok', status: 204, value: true })

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByTestId('admission-request')).toHaveTextContent(pending.email)
    fireEvent.click(screen.getByTestId('admission-approve'))

    expect(decide).toHaveBeenCalledWith(expect.any(Function), 'u1', 'approve')
  })
})
