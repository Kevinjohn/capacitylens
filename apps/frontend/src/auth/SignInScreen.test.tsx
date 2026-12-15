import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const signInEmail = vi.fn()
const requestPasswordReset = vi.fn()
const signUp = vi.fn()
vi.mock('./authApi', () => ({
  authApi: {
    signUp: (...args: unknown[]) => signUp(...args),
    signIn: {
      email: (...args: unknown[]) => signInEmail(...args),
    },
    requestPasswordReset: (...args: unknown[]) => requestPasswordReset(...args),
  },
}))

import { SignInScreen } from './SignInScreen'
import { m } from '@/i18n'

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  signInEmail.mockReset()
  requestPasswordReset.mockReset()
  signUp.mockReset()
})

describe('SignInScreen', () => {
  it('signs in with email and password and notifies onSignedIn', async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null })
    const onSignedIn = vi.fn()
    render(<SignInScreen onSignedIn={onSignedIn} />)

    expect(document.title).toBe('Sign in · CapacityLens')
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce())
  })

  it('rejects oversized password input client-side without calling the API', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)
    const password = 'x'.repeat(257)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByRole('alert')).toHaveTextContent(m.sign_in_password_input_too_long())
    expect(signInEmail).not.toHaveBeenCalled()
  })

  it('surfaces API refusal and network errors cleanly', async () => {
    signInEmail.mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid email or password.' },
    })
    render(<SignInScreen onSignedIn={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      signInEmail.mockRejectedValueOnce(new TypeError('offline'))
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(m.sign_in_network_error())
    } finally {
      consoleError.mockRestore()
    }
  })
})
