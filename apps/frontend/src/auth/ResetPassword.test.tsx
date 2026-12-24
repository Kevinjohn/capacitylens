import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { m } from '@/i18n'
import { resolveResetPasswordFailureMessage } from './resetPasswordFailure'
import { ResetPassword } from './ResetPassword'
import { authApi } from './authApi'

type Inspection = Awaited<ReturnType<typeof authApi.inspectPasswordReset>>
const validLink = { data: { valid: true }, error: null } as Inspection

beforeEach(() => {
  vi.spyOn(authApi, 'inspectPasswordReset').mockResolvedValue(validLink)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ResetPassword', () => {
  it('maps API error codes and fallback shapes to user-facing messages', () => {
    expect(resolveResetPasswordFailureMessage({ code: 'E_INVALID_TOKEN' })).toBe(
      m.reset_err_invalid()
    )
    expect(resolveResetPasswordFailureMessage({ code: 'E_ACCOUNT_KIT_COMMON_PASSWORD' })).toBe(
      m.password_err_common()
    )
    expect(resolveResetPasswordFailureMessage({ code: 'E_ACCOUNT_KIT_CONTEXT_PASSWORD' })).toBe(
      m.password_err_context()
    )
    expect(resolveResetPasswordFailureMessage({}, 404)).toBe(m.reset_err_unavailable())
    expect(resolveResetPasswordFailureMessage(null as unknown as { code?: string })).toBe(
      m.reset_err_generic()
    )
  })

  it('shows invalid-link guidance when inspection rejects the bearer', async () => {
    vi.spyOn(authApi, 'inspectPasswordReset').mockResolvedValue({
      data: { valid: false },
      error: null,
    } as Inspection)

    render(
      <MemoryRouter initialEntries={['/reset-password#token=expired-token']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPassword />} />
        </Routes>
      </MemoryRouter>
    )

    expect(await screen.findByTestId('reset-invalid')).toBeInTheDocument()
  })

  it.each([
    [7, 'The password must be at least 8 characters.'],
    [129, 'The password must be at most 128 characters.'],
  ])('explains the length limit for a password of %i characters', async (length, message) => {
    const resetSpy = vi.spyOn(authApi, 'resetPassword')
    render(
      <MemoryRouter initialEntries={['/reset-password#token=single-use-token']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPassword />} />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.change(await screen.findByTestId('reset-new-password'), {
      target: { value: 'a'.repeat(length) },
    })
    fireEvent.click(screen.getByTestId('reset-submit'))

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(resetSpy).not.toHaveBeenCalled()
  })

  it('validates password confirmation mismatch before calling resetPassword', async () => {
    const resetSpy = vi.spyOn(authApi, 'resetPassword')
    render(
      <MemoryRouter initialEntries={['/reset-password#token=single-use-token']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPassword />} />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.change(await screen.findByTestId('reset-new-password'), {
      target: { value: 'a-strong-unique-passphrase' },
    })
    fireEvent.change(screen.getByTestId('reset-confirm-password'), {
      target: { value: 'a-different-passphrase' },
    })
    fireEvent.click(screen.getByTestId('reset-submit'))

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(resetSpy).not.toHaveBeenCalled()
  })
})
