import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { authApi } from './authApi'
import { SignUpForm } from './SignUpForm'

afterEach(() => vi.restoreAllMocks())

it.each([
  ['a blank name', '   ', 'Enter your name.'],
  ['a name of 101 characters', 'a'.repeat(101), 'This is too long.'],
  ['a name with an emoji', 'Clark 🚀', 'Remove emoji or special characters.'],
])('explains why it refuses %s', (_description, name, message) => {
  const signUp = vi.spyOn(authApi, 'signUp')
  render(<SignUpForm onBackToSignIn={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(screen.getByRole('alert')).toHaveTextContent(message)
  expect(signUp).not.toHaveBeenCalled()
})
