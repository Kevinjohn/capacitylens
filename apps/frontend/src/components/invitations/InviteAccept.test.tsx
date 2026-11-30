import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import type { ProductHttpErrorBody } from '@capacitylens/shared/api/httpErrors'
import { InviteAccept } from './InviteAccept'
import { createRequestLog, readRequestTarget } from '@/test/fetchRequests'
import type { RequestLog } from '@/test/fetchRequests'

const acceptances = (log: RequestLog) =>
  log.read().then((calls) => calls.filter(({ path }) => path.endsWith('/acceptance')))

// The preview and the sign-up each answer from their own route.
function answer(preview: Response, acceptance?: () => Promise<Response>): RequestLog {
  const log = createRequestLog()
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof globalThis.fetch>(async (input, init) => {
      log.record(input, init)
      return readRequestTarget(input, init).path.endsWith('/preview')
        ? preview.clone()
        : (acceptance?.() ?? Promise.reject(new Error('Unexpected sign-up')))
    })
  )
  return log
}

const preview = {
  email: 'clark.kent@wayne.test',
  companyName: 'Wayne Enterprises',
  role: 'editor',
}

function renderPage() {
  render(
    <StrictMode>
      <InviteAccept token="single-use-token" />
    </StrictMode>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('InviteAccept outcomes', () => {
  it.each([429, 500])(
    'reports a %i preview as unavailable, not as an invalid invitation',
    async (status) => {
      answer(new Response(null, { status }))
      renderPage()
      expect(await screen.findByTestId('invite-error')).toHaveTextContent(
        'Could not check this invitation right now. Wait a moment, then reopen the original invitation link.'
      )
    }
  )

  it('asks the person to reopen the original invitation after a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    renderPage()
    expect(await screen.findByTestId('invite-error')).toHaveTextContent(
      'Could not reach the server. Check your connection and reopen the original invitation link.'
    )
  })

  it('reports a not-found preview as an invalid invitation', async () => {
    answer(new Response(null, { status: 404 }))
    renderPage()
    expect(await screen.findByTestId('invite-error')).toHaveTextContent(
      'This invitation is invalid or has expired'
    )
  })

  it('shows the company name from the preview', async () => {
    const requests = answer(Response.json({ data: preview }))
    renderPage()
    expect(await screen.findByTestId('invite-company')).toHaveTextContent('Wayne Enterprises')
    expect(await requests.read()).toHaveLength(1)
  })

  it('hides the company line when the preview has no company name', async () => {
    answer(Response.json({ data: { ...preview, companyName: null } }))
    renderPage()
    expect(await screen.findByTestId('invite-role')).toBeInTheDocument()
    expect(screen.queryByTestId('invite-company')).not.toBeInTheDocument()
  })

  it('sends the person to sign in when the sign-up answer is lost', async () => {
    const fetch = answer(Response.json({ data: preview }), () =>
      Promise.reject(new TypeError('offline'))
    )
    renderPage()
    fireEvent.change(await screen.findByTestId('invite-name'), { target: { value: 'Clark Kent' } })
    fireEvent.change(screen.getByTestId('invite-password'), {
      target: { value: 'invitation-password-2026' },
    })
    fireEvent.click(screen.getByTestId('invite-submit'))
    expect(await screen.findByTestId('invite-uncertain')).toBeInTheDocument()
    expect(screen.queryByTestId('invite-password')).not.toBeInTheDocument()
    expect(await acceptances(fetch)).toHaveLength(1)
  })

  it('keeps the form and shows existing-account guidance for E_EMAIL_IN_USE', async () => {
    const registered = {
      errors: [
        {
          code: 'E_EMAIL_IN_USE',
          message: 'An account already uses this email. Sign in or reset your password.',
        },
      ],
    } satisfies ProductHttpErrorBody
    const fetch = answer(Response.json({ data: preview }), async () =>
      Response.json(registered, { status: 409 })
    )
    renderPage()
    fireEvent.change(await screen.findByTestId('invite-name'), { target: { value: 'Clark Kent' } })
    fireEvent.change(screen.getByTestId('invite-password'), {
      target: { value: 'invitation-password-2026' },
    })
    fireEvent.click(screen.getByTestId('invite-submit'))

    expect(
      await screen.findByText('An account already exists for this address. Sign in instead.')
    ).toBeInTheDocument()
    expect(screen.getByTestId('invite-name')).toBeInTheDocument()
    expect(screen.getByTestId('invite-password')).toBeInTheDocument()
    expect(screen.getByTestId('invite-submit')).toBeEnabled()
    expect(screen.queryByTestId('invite-uncertain')).not.toBeInTheDocument()
    const [signUp] = await acceptances(fetch)
    expect(signUp?.path).toBe('/api/v1/invitations/acceptance')
    expect(JSON.parse(String(signUp?.body))).toEqual({
      token: 'single-use-token',
      name: 'Clark Kent',
      password: 'invitation-password-2026',
    })
  })
})

it.each(['not json', JSON.stringify({ role: 'editor' })])(
  'reports an unreadable or malformed successful preview as unavailable',
  async (body) => {
    answer(new Response(body, { status: 200 }))
    renderPage()
    expect(await screen.findByTestId('invite-error')).toHaveTextContent(
      'Could not check this invitation right now'
    )
  }
)
