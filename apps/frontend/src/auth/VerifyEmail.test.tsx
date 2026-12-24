import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createDeferred } from '@/test/createDeferred'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { authApi } from './authApi'
import { VerifyEmail } from './VerifyEmail'

const chosen = 'chosen-password-2026'

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/verify-email#token=single-use-token']}>
      <Link to="/verify-email#token=replacement-token">Open replacement link</Link>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmail />} />
      </Routes>
    </MemoryRouter>
  )
}

afterEach(() => vi.restoreAllMocks())

describe('VerifyEmail outcomes', () => {
  it('offers a retry, not an invalid link, when the link cannot be checked', async () => {
    vi.spyOn(authApi, 'inspectEmailVerification')
      .mockResolvedValueOnce({ data: null, error: { message: 'Unavailable', status: 503 } })
      .mockResolvedValueOnce({ data: { valid: true }, error: null })
    renderPage()
    expect(await screen.findByTestId('verify-unavailable')).toBeInTheDocument()
    expect(screen.queryByTestId('verify-invalid')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('verify-password')).toBeInTheDocument()
  })

  it('clears the previous link result while a replacement token is inspected', async () => {
    const next = createDeferred<Awaited<ReturnType<typeof authApi.inspectEmailVerification>>>()
    const inspect = vi
      .spyOn(authApi, 'inspectEmailVerification')
      .mockResolvedValueOnce({ data: { valid: false }, error: null })
      .mockReturnValueOnce(next.promise)
    renderPage()
    expect(await screen.findByTestId('verify-invalid')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'Open replacement link' }))

    expect(inspect).toHaveBeenLastCalledWith('replacement-token')
    expect(screen.queryByTestId('verify-invalid')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    await act(async () => next.resolve({ data: { valid: true }, error: null }))
    expect(await screen.findByTestId('verify-password')).toHaveValue('')
  })

  it('still reports a link the server rejected as invalid', async () => {
    vi.spyOn(authApi, 'inspectEmailVerification').mockResolvedValue({
      data: { valid: false },
      error: null,
    })
    renderPage()
    expect(await screen.findByTestId('verify-invalid')).toBeInTheDocument()
  })

  it.each([400, 422])('reports a link refused with status %i as invalid', async (status) => {
    vi.spyOn(authApi, 'inspectEmailVerification').mockResolvedValue({
      data: null,
      error: { message: 'Invalid', status },
    })
    renderPage()
    expect(await screen.findByTestId('verify-invalid')).toBeInTheDocument()
    expect(screen.queryByTestId('verify-unavailable')).not.toBeInTheDocument()
  })

  it.each([
    [7, 'The password must be at least 8 characters.'],
    [129, 'The password must be at most 128 characters.'],
  ])('explains the length limit for a password of %i characters', async (length, message) => {
    vi.spyOn(authApi, 'inspectEmailVerification').mockResolvedValue({
      data: { valid: true },
      error: null,
    })
    const complete = vi.spyOn(authApi, 'completeEmailVerification')
    renderPage()
    fireEvent.change(await screen.findByTestId('verify-password'), {
      target: { value: 'a'.repeat(length) },
    })
    fireEvent.click(screen.getByTestId('verify-submit'))
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(complete).not.toHaveBeenCalled()
  })

  it('reports a committed confirmation as done even when a later step failed', async () => {
    vi.spyOn(authApi, 'inspectEmailVerification').mockResolvedValue({
      data: { valid: true },
      error: null,
    })
    vi.spyOn(authApi, 'completeEmailVerification').mockResolvedValue({
      data: null,
      error: { message: 'Confirmed', status: 503, code: 'E_VERIFICATION_COMMITTED' },
    })
    renderPage()
    fireEvent.change(await screen.findByTestId('verify-password'), { target: { value: chosen } })
    fireEvent.click(screen.getByTestId('verify-submit'))
    expect(await screen.findByTestId('verify-success')).toBeInTheDocument()
    expect(screen.queryByTestId('verify-uncertain')).not.toBeInTheDocument()
  })

  it('does not return to the form when the confirmation answer is lost', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(authApi, 'inspectEmailVerification').mockResolvedValue({
      data: { valid: true },
      error: null,
    })
    const complete = vi
      .spyOn(authApi, 'completeEmailVerification')
      .mockRejectedValue(new TypeError('offline'))
    renderPage()
    fireEvent.change(await screen.findByTestId('verify-password'), { target: { value: chosen } })
    fireEvent.click(screen.getByTestId('verify-submit'))
    expect(await screen.findByTestId('verify-uncertain')).toBeInTheDocument()
    expect(screen.queryByTestId('verify-password')).not.toBeInTheDocument()
    expect(complete).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toBeInTheDocument()
  })
})
