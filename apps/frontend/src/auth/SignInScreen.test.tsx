import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

// Mock the product auth api so the forms can submit without a real server. Its methods return
// a typed { data, error } result so each form sets its inline error
// and the per-control describedby wires up.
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
import { MAX_NAME_LENGTH } from '@capacitylens/shared/lib/strings'

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  signInEmail.mockReset()
  requestPasswordReset.mockReset()
  signUp.mockReset()
})

function setsDescriptiveTitleOutsideAppShell() {
  document.title = 'Schedule · CapacityLens'

  render(<SignInScreen onSignedIn={vi.fn()} />)

  expect(document.title).toBe('Sign in · CapacityLens')
}

describe('SignInScreen — password sign-in', () => {
  it(
    'sets a descriptive title while rendering outside the app shell',
    setsDescriptiveTitleOutsideAppShell
  )

  it('opens the app after a successful password sign-in without a local challenge', async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null })
    const onSignedIn = vi.fn()
    render(<SignInScreen onSignedIn={onSignedIn} />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce())
    expect(screen.queryByLabelText('Authentication code')).not.toBeInTheDocument()
  })

  it('presents a clear heading and full-width primary sign-in action', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)

    expect(screen.getByRole('main')).toHaveClass('max-w-md')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toHaveClass('text-2xl')
    const signInButton = screen.getByRole('button', { name: 'Sign in' })
    expect(signInButton).toHaveClass('w-full')
    expect(signInButton).toHaveAttribute('data-variant', 'default')
  })

  it('keeps an oversized current password intact and refuses to send it', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)
    const password = 'x'.repeat(257)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByLabelText('Password')).toHaveValue(password)
    expect(screen.getByRole('alert')).toHaveTextContent(m.sign_in_password_input_too_long())
    expect(signInEmail).not.toHaveBeenCalled()
  })
})

describe('SignInScreen — per-control error cues (WCAG 3.3.1)', () => {
  it('surfaces a network error and re-enables sign in when the request throws', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      signInEmail.mockRejectedValue(new TypeError('offline'))
      render(<SignInScreen onSignedIn={vi.fn()} />)

      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'correct-password' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(m.sign_in_network_error())
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
    } finally {
      consoleError.mockRestore()
    }
  })

  it('surfaces the product API message for password sign-in refusal', async () => {
    signInEmail.mockResolvedValue({ data: null, error: { message: 'Invalid email or password.' } })
    render(<SignInScreen onSignedIn={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
  })

  it('clears a form error when switching sign-in modes', async () => {
    signInEmail.mockResolvedValue({ data: null, error: { message: 'Invalid email or password.' } })
    render(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'robin@example.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')

    fireEvent.click(screen.getByTestId('sign-up-mode'))

    expect(screen.getByRole('heading', { name: 'Create account' })).toBeInTheDocument()
    expect(screen.queryByText('Invalid email or password.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('sign-in-mode'))
    expect(screen.queryByText('Invalid email or password.')).not.toBeInTheDocument()
  })

  it('returns to sign-in if open sign-up becomes unavailable while active', () => {
    const onSignedIn = vi.fn()
    const { rerender } = render(<SignInScreen allowOpenSignUp onSignedIn={onSignedIn} />)
    fireEvent.click(screen.getByTestId('sign-up-mode'))
    expect(screen.getByRole('heading', { name: m.sign_up_heading() })).toBeVisible()

    rerender(<SignInScreen onSignedIn={onSignedIn} />)

    expect(screen.getByLabelText('Email')).toBeVisible()
    expect(screen.getByLabelText('Password')).toBeVisible()
    expect(screen.getByRole('button', { name: m.sign_in_button() })).toBeVisible()
  })

  it('normalizes a pasted sign-in email before authenticating', async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null })
    render(<SignInScreen onSignedIn={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: '  Person@Example.COM  ' },
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() =>
      expect(signInEmail).toHaveBeenCalledWith({
        email: 'person@example.com',
        password: 'correct-password',
      })
    )
  })

  it('gives the email/password inputs ids and no aria-describedby before any error', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)
    const email = screen.getByLabelText('Email')
    const password = screen.getByLabelText('Password')

    expect(email).toHaveAttribute('id')
    expect(password).toHaveAttribute('id')

    expect(email).not.toHaveAttribute('aria-describedby')
    expect(password).not.toHaveAttribute('aria-describedby')
  })

  it('points both inputs at the error message via aria-describedby after a failed sign-in', async () => {
    signInEmail.mockResolvedValue({ error: { message: 'Invalid email or password.' } })
    render(<SignInScreen onSignedIn={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Invalid email or password.')
    const errorId = alert.getAttribute('id')
    expect(errorId).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByLabelText('Email')).toHaveAttribute('aria-describedby', errorId)
      expect(screen.getByLabelText('Password')).toHaveAttribute('aria-describedby', errorId)
    })
  })
})

// Before the first company exists, the first identity arrives through the operator's setup link,
// and nobody can sign in yet, so the sign-in screen only explains where to go.
describe('SignInScreen — before company setup (needsSetup)', () => {
  it('points to the setup link and renders no unusable sign-in form', () => {
    render(<SignInScreen needsSetup passwordResetEmail onSignedIn={vi.fn()} />)
    expect(screen.queryByText(m.sign_in_subtitle())).not.toBeInTheDocument()
    expect(screen.getByTestId('sign-in-setup-needed')).toHaveTextContent(
      m.sign_in_setup_link_needed({ app: 'CapacityLens' })
    )
    expect(screen.getByRole('status')).toBe(screen.getByTestId('sign-in-setup-needed'))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: m.sign_in_forgot_password() })
    ).not.toBeInTheDocument()
  })

  it('keeps the sign-in form and password recovery once an identity exists', () => {
    render(<SignInScreen passwordResetEmail onSignedIn={vi.fn()} />)
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('shows no setup notice by default', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)
    expect(screen.queryByTestId('sign-in-setup-needed')).not.toBeInTheDocument()
  })
})

describe('SignInScreen — degraded 401 body notice', () => {
  it('shows the non-terminal advisory above the form when degraded is true', () => {
    render(<SignInScreen degraded onSignedIn={vi.fn()} />)
    expect(
      screen.getByText(
        'Sign-in configuration could not be loaded. Try again shortly or contact your administrator.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByText(/single sign-on|fallback/i)).not.toBeInTheDocument()

    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })

  it('renders no advisory by default (a well-formed body)', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)
    expect(screen.queryByText(/sign-in configuration could not be loaded/i)).not.toBeInTheDocument()
  })
})

describe('SignInScreen — unsaved session-expiry notice', () => {
  it('surfaces the captured write loss without blocking sign-in', () => {
    render(<SignInScreen hadUnsavedChanges onSignedIn={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      /could not be saved before your session expired/i
    )
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('does not claim loss for an ordinary signed-out boot', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)
    expect(
      screen.queryByText(/could not be saved before your session expired/i)
    ).not.toBeInTheDocument()
  })
})

it('reveals email password recovery and shows a neutral confirmation', async () => {
  requestPasswordReset.mockResolvedValue({ data: { ok: true }, error: null })
  render(<SignInScreen passwordResetEmail onSignedIn={vi.fn()} />)
  expect(screen.queryByTestId('forgot-password-email')).not.toBeInTheDocument()
  fireEvent.click(screen.getByTestId('forgot-password'))
  fireEvent.change(screen.getByTestId('forgot-password-email'), {
    target: { value: 'bruce@example.test' },
  })
  fireEvent.click(screen.getByTestId('forgot-password-submit'))
  expect(await screen.findByTestId('forgot-password-confirmation')).toHaveTextContent(
    "If an account uses that address, we've emailed a reset link."
  )
  expect(requestPasswordReset).toHaveBeenCalledWith('bruce@example.test')
})

describe('SignInScreen — open sign-up', () => {
  it('offers no account creation unless the server allows it', () => {
    render(<SignInScreen onSignedIn={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Create one' })).not.toBeInTheDocument()
  })

  it('offers no account creation while setup is needed, even when allowed', () => {
    render(<SignInScreen needsSetup allowOpenSignUp onSignedIn={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Create one' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('sign-up-form')).not.toBeInTheDocument()
  })

  it('switches to a name-and-email form, sends no password and confirms by email', async () => {
    signUp.mockResolvedValue({ data: { verificationSent: true }, error: null })
    render(<SignInScreen allowOpenSignUp passwordResetEmail onSignedIn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }))
    expect(screen.getByRole('heading', { name: 'Create account' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveAttribute('type', 'button')
    expect(
      screen.queryByRole('button', { name: m.sign_in_forgot_password() })
    ).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Clark Kent ' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' Clark@Wayne.example ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByTestId('sign-up-sent')).toHaveTextContent(
      m.sign_up_check_email({ email: 'clark@wayne.example' })
    )
    expect(screen.queryByTestId('sign-in-mode')).not.toBeInTheDocument()
    expect(signUp).toHaveBeenCalledWith({ name: 'Clark Kent', email: 'clark@wayne.example' })
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }))
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByTestId('sign-up-mode')).toBeInTheDocument()
  })

  it('keeps the mode toggle when a sign-up reply lands after leaving the form', async () => {
    let reply: (value: unknown) => void = () => {}
    signUp.mockReturnValue(new Promise((resolve) => (reply = resolve)))
    render(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clark Kent' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'clark@wayne.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    fireEvent.click(screen.getByTestId('sign-in-mode'))
    reply({ data: { verificationSent: true }, error: null })
    await waitFor(() => expect(signUp).toHaveBeenCalled())
    await Promise.resolve()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByTestId('sign-up-mode')).toBeInTheDocument()
  })

  it('shows the mode toggle again when sign-up is withdrawn while its confirmation shows', async () => {
    signUp.mockResolvedValue({ data: { verificationSent: true }, error: null })
    const { rerender } = render(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clark Kent' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'clark@wayne.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await screen.findByTestId('sign-up-sent')
    rerender(<SignInScreen allowOpenSignUp={false} onSignedIn={vi.fn()} />)
    rerender(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    expect(screen.getByTestId('sign-up-form')).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-mode')).toBeInTheDocument()
  })

  it('says when the confirmation email could not be sent', async () => {
    signUp.mockResolvedValue({ data: { verificationSent: false }, error: null })
    render(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clark Kent' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'clark@wayne.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByTestId('sign-up-sent')).toHaveTextContent(m.sign_up_email_not_sent())
  })

  it.each([
    [
      'an address in use',
      'E_EMAIL_IN_USE',
      'An account already uses this email. Sign in or reset your password.',
    ],
    ['closed sign-up', 'E_SIGN_UP_CLOSED', 'Sign-up is closed.'],
    ['unconfigured mail', 'E_MAIL_UNAVAILABLE', 'Email is not configured.'],
  ])('shows %s inline and keeps the form', async (_label, code, message) => {
    signUp.mockResolvedValue({ data: null, error: { status: 409, code, message } })
    render(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clark Kent' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'clark@wayne.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByTestId('sign-up-form')).toBeInTheDocument()
  })

  it('checks the name and address before sending', () => {
    render(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'clark@wayne.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('alert')).toHaveTextContent(m.invite_err_name_required())
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'a'.repeat(MAX_NAME_LENGTH + 1) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('alert')).toHaveTextContent(m.validation_text_too_long())
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clark 🚀' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('alert')).toHaveTextContent(m.validation_text_invalid())
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Clark Kent' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-address' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('alert')).toHaveTextContent(m.identity_err_email())
    expect(signUp).not.toHaveBeenCalled()
  })

  it('canonicalizes display-name whitespace before sending sign-up', async () => {
    signUp.mockResolvedValue({ data: { verificationSent: true }, error: null })
    render(<SignInScreen allowOpenSignUp onSignedIn={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Clark   Kent  ' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'clark@wayne.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByTestId('sign-up-sent')).toBeInTheDocument()
    expect(signUp).toHaveBeenCalledWith({ name: 'Clark Kent', email: 'clark@wayne.example' })
  })
})
