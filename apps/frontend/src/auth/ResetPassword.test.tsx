import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import type { MockInstance } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createDeferred } from '@/test/createDeferred'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '@capacitylens/shared/domain/password'
import { m } from '@/i18n'
import { resolveResetPasswordFailureMessage } from './resetPasswordFailure'
import { ResetPassword } from './ResetPassword'
import { authApi } from './authApi'

type Inspection = Awaited<ReturnType<typeof authApi.inspectPasswordReset>>
const validLink = { data: { valid: true }, error: null } as Inspection
let inspect: MockInstance<typeof authApi.inspectPasswordReset>
beforeEach(() => {
  inspect = vi.spyOn(authApi, 'inspectPasswordReset').mockResolvedValue(validLink)
})

function renderForm(path = '/reset-password/single-use-token', route = '/reset-password/:token') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/reset-password/replacement-token">Open replacement link</Link>
      <Routes>
        <Route path={route} element={<ResetPassword />} />
      </Routes>
    </MemoryRouter>
  )
}

async function submitPasswords(password: string, confirmation = password) {
  fireEvent.change(await screen.findByTestId('reset-new-password'), { target: { value: password } })
  fireEvent.change(screen.getByTestId('reset-confirm-password'), {
    target: { value: confirmation },
  })
  fireEvent.click(screen.getByTestId('reset-submit'))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// The redeem endpoint returns typed failure codes, so each supported code and malformed shape must map to a fixed user-facing recovery message.
describe('ResetPassword — maps native API error codes to recovery guidance', () => {
  it('maps E_INVALID_TOKEN to the invalid-link message', () => {
    expect(resolveResetPasswordFailureMessage({ code: 'E_INVALID_TOKEN' })).toBe(
      m.reset_err_invalid()
    )
  })

  it('maps screened-out passwords to messages that name the reason', () => {
    expect(resolveResetPasswordFailureMessage({ code: 'E_ACCOUNT_KIT_COMMON_PASSWORD' })).toBe(
      m.password_err_common()
    )
    expect(resolveResetPasswordFailureMessage({ code: 'E_ACCOUNT_KIT_CONTEXT_PASSWORD' })).toBe(
      m.password_err_context()
    )
  })

  it('falls back to the generic message for an unrecognised code', () => {
    expect(resolveResetPasswordFailureMessage({ code: 'SOME_FUTURE_CODE' })).toBe(
      m.reset_err_generic()
    )
  })

  it('falls back to the generic message when code is missing', () => {
    expect(resolveResetPasswordFailureMessage({})).toBe(m.reset_err_generic())
  })

  it('maps an unmounted reset endpoint to terminal administrator guidance', () => {
    expect(resolveResetPasswordFailureMessage({}, 404)).toBe(m.reset_err_unavailable())
  })

  it('falls back to the generic message for a non-object body (e.g. a bare JSON `null`)', () => {
    // The call site casts an untyped fetch body `as { code?: string }` without validating shape,
    // a server that answers valid-but-unexpected JSON (null, a string, an array) must not throw here.
    expect(resolveResetPasswordFailureMessage(null as unknown as { code?: string })).toBe(
      m.reset_err_generic()
    )
  })
})

describe('ResetPassword — one-shot request outcomes', () => {
  it('clears the previous link result while a replacement token is inspected', async () => {
    const next = createDeferred<Inspection>()
    inspect
      .mockResolvedValueOnce({ data: { valid: false }, error: null })
      .mockReturnValueOnce(next.promise)
    renderForm()
    expect(await screen.findByTestId('reset-invalid')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'Open replacement link' }))

    expect(inspect).toHaveBeenLastCalledWith('replacement-token')
    expect(screen.queryByTestId('reset-invalid')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    await act(async () => next.resolve(validLink))
    expect(await screen.findByTestId('reset-new-password')).toHaveValue('')
  })

  it('reports a link with no token without fetching or offering the form', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderForm('/reset-password', '/reset-password')

    expect(await screen.findByTestId('reset-invalid')).toHaveTextContent(
      m.reset_err_missing_token()
    )
    expect(screen.queryByTestId('reset-new-password')).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(inspect).not.toHaveBeenCalled()
    const signInLink = screen.getByRole('link', { name: m.reset_go_signin() })
    expect(signInLink).toHaveAttribute('href', '/')
    expect(signInLink.closest('button')).toBeNull()
  })

  it.each([
    {
      password: 'short',
      label: 'too short',
      expected: () => m.reset_err_short({ min: MIN_PASSWORD_LENGTH }),
    },
    {
      password: 'x'.repeat(MAX_PASSWORD_LENGTH + 1),
      label: 'too long',
      expected: () => m.reset_err_long({ max: MAX_PASSWORD_LENGTH }),
    },
  ])('rejects a password that is $label without fetching', async ({ password, expected }) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderForm()

    await submitPasswords(password)

    expect(await screen.findByText(expected())).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a mismatched confirmation without fetching', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderForm()

    await submitPasswords('valid-new-password-123', 'different-new-password-123')

    expect(await screen.findByText(m.reset_err_mismatch())).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('ResetPassword — terminal request outcomes', () => {
  it('directs a consumed proof to a new link using the native API code without rendering raw details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            errors: [{ code: 'E_INVALID_TOKEN', message: 'private reset proof detail' }],
          }),
          { status: 400 }
        )
      )
    )
    renderForm()

    await submitPasswords('valid-new-password-123')

    expect(await screen.findByText(m.reset_err_invalid())).toBeInTheDocument()
    expect(screen.queryByText(m.reset_err_generic())).not.toBeInTheDocument()
    expect(screen.queryByText('private reset proof detail')).not.toBeInTheDocument()
  })

  it('renders the terminal success state after a successful reset', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })))
    renderForm()

    await submitPasswords('valid-new-password-123')

    expect(await screen.findByTestId('reset-success')).toHaveTextContent(m.reset_success())
    expect(screen.queryByText(m.reset_unknown_outcome())).not.toBeInTheDocument()
    expect(screen.queryByTestId('reset-submit')).not.toBeInTheDocument()
  })

  it('treats a transport rejection as unknown and does not reopen the form', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    renderForm()

    await submitPasswords('valid-new-password-123')

    expect(await screen.findByTestId('reset-success')).toHaveTextContent(m.reset_unknown_outcome())
    expect(screen.queryByTestId('reset-submit')).not.toBeInTheDocument()
  })

  it.each([408, 503])(
    'treats HTTP %s as unknown and prevents blind token resubmission',
    async (status) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })))

      renderForm()
      await submitPasswords('valid-new-password-123')

      expect(await screen.findByText(/reset request had an unknown outcome/i)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/')
      expect(screen.queryByTestId('reset-submit')).not.toBeInTheDocument()
      await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    }
  )

  it('explains that reset is unavailable when the endpoint is not mounted', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })))

    renderForm()
    await submitPasswords('valid-new-password-123')

    expect(
      await screen.findByText(/password reset is not available on this instance/i)
    ).toBeInTheDocument()
    expect(screen.queryByText(/please try again/i)).not.toBeInTheDocument()
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  })
})

describe('ResetPassword — link inspection on load', () => {
  it('checks the link before showing the form', async () => {
    renderForm()
    expect(screen.getByRole('status')).toHaveTextContent(m.reset_checking())
    expect(screen.queryByTestId('reset-new-password')).not.toBeInTheDocument()
    expect(await screen.findByTestId('reset-new-password')).toBeInTheDocument()
    expect(inspect).toHaveBeenCalledWith('single-use-token')
  })

  it.each([
    ['a spent or expired link', { data: { valid: false }, error: null }],
    [
      'a refused link (400)',
      { data: null, error: { status: 400, code: 'E_INVALID_TOKEN', message: 'x' } },
    ],
    [
      'a malformed token (422)',
      { data: null, error: { status: 422, code: 'E_VALIDATION_ERROR', message: 'x' } },
    ],
  ])('reports %s at once, with no password inputs', async (_label, answer) => {
    inspect.mockResolvedValue(answer as Inspection)
    renderForm()
    expect(await screen.findByTestId('reset-invalid')).toHaveTextContent(m.reset_err_invalid())
    const signInLink = screen.getByRole('link', { name: m.reset_go_signin() })
    expect(signInLink).toHaveAttribute('href', '/')
    expect(signInLink.closest('button')).toBeNull()
    expect(screen.queryByTestId('reset-new-password')).not.toBeInTheDocument()
  })

  it.each([
    [
      'a 503',
      () =>
        inspect.mockResolvedValueOnce({
          data: null,
          error: { status: 503, message: 'x' },
        } as Inspection),
    ],
    ['a transport failure', () => inspect.mockRejectedValueOnce(new TypeError('offline'))],
  ])('treats %s as unavailable, not invalid, and retries into the form', async (_label, fail) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    fail()
    renderForm()
    expect(await screen.findByTestId('reset-unavailable')).toHaveTextContent(
      m.reset_check_unavailable()
    )
    expect(screen.queryByTestId('reset-invalid')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: m.reset_retry() }))
    expect(await screen.findByTestId('reset-new-password')).toBeInTheDocument()
    expect(inspect).toHaveBeenCalledTimes(2)
  })
})
