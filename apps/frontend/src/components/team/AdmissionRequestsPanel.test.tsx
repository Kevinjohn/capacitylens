import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { AdmissionQueueStatus } from '@capacitylens/shared/account/types'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import type { AdmissionRequest } from '@/account/teamAccessTypes'
import { AdmissionRequestsPanel } from './AdmissionRequestsPanel'

const request = (
  userId: string,
  email: string,
  approval: AdmissionQueueStatus = 'pending'
): AdmissionRequest => ({ userId, email, requestedAt: null, invitedRole: 'viewer', approval })

const pageResponse = (requests: AdmissionRequest[], nextCursor: string | null = null) =>
  Response.json({
    data: requests.map((row) => ({
      userId: row.userId,
      email: row.email,
      requestedAt: row.requestedAt,
      invitation: row.invitedRole ? { role: row.invitedRole } : null,
    })),
    metadata: { nextCursor },
  })

function requestTarget(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost')
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  return {
    url,
    method,
    status: (url.searchParams.get('status') ?? 'pending') as AdmissionQueueStatus,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('AdmissionRequestsPanel', () => {
  it('shows empty state when nobody is waiting for approval', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => pageResponse([]))
    )

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByText('Nobody is waiting for approval.')).toBeInTheDocument()
  })

  it('surfaces a read error and allows retry', async () => {
    let failedOnce = false
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { status } = requestTarget(input, init)
      if (status === 'pending' && !failedOnce) {
        failedOnce = true
        return Response.json({ errors: [{ message: 'Unavailable' }] }, { status: 503 })
      }
      return pageResponse(status === 'pending' ? [request('u1', 'diana.prince@example.com')] : [])
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByTestId('admission-request')).toHaveTextContent(
      'diana.prince@example.com'
    )
    expect(fetchMock).toHaveBeenCalled()
  })

  it('lists pending requests and approves a request', async () => {
    const pending = request('u1', 'diana.prince@example.com')
    const decisions: { path: string; body: unknown }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method, status } = requestTarget(input, init)
        if (method === 'POST') {
          const rawBody =
            typeof init?.body === 'string'
              ? init.body
              : input instanceof Request
                ? await input.clone().text()
                : '{}'
          decisions.push({ path: url.pathname, body: JSON.parse(rawBody) })
          return new Response(null, { status: 204 })
        }
        return pageResponse(status === 'pending' ? [pending] : [])
      })
    )

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByTestId('admission-request')).toHaveTextContent(pending.email)
    fireEvent.click(screen.getByTestId('admission-approve'))

    await waitFor(() =>
      expect(decisions).toEqual([
        {
          path: '/api/v1/admission/requests/u1/decisions',
          body: { decision: 'approve', companyId: 'acme' },
        },
      ])
    )
  })

  it('continues a search that stopped before its first match', async () => {
    const match = request('u1', 'diana.prince@example.com')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, status } = requestTarget(input, init)
        if (status !== 'pending') return pageResponse([])
        if (!url.searchParams.get('search')) return pageResponse([request('u2', 'x@example.com')])
        return url.searchParams.get('cursor') === 'later'
          ? pageResponse([match])
          : pageResponse([], 'later')
      })
    )

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'diana' } })

    fireEvent.click(await screen.findByRole('button', { name: /next/i }))
    expect(await screen.findByText(match.email)).toBeInTheDocument()
  })

  it.each([
    { found: 'no match', first: [], message: true },
    { found: 'an earlier match', first: [request('u1', 'diana@example.com')], message: false },
  ])('ends a continued search on its last page after $found', async ({ first, message }) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, status } = requestTarget(input, init)
        if (status !== 'pending') return pageResponse([])
        if (!url.searchParams.get('search')) return pageResponse([request('u2', 'x@example.com')])
        return url.searchParams.get('cursor') ? pageResponse([]) : pageResponse(first, 'later')
      })
    )

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'diana' } })
    fireEvent.click(await screen.findByRole('button', { name: /next/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /next/i })).toHaveAttribute('aria-disabled', 'true')
      expect(screen.queryByTestId('admission-request')).not.toBeInTheDocument()
      expect(screen.queryAllByText(/matches “diana”/).length > 0).toBe(message)
    })
  })
})
