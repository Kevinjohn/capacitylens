import { expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { EditDisplayNameDialog } from './EditDisplayNameDialog'

it.each([
  ['a blank name', '   ', 'Name is required.'],
  ['a name of 101 characters', 'a'.repeat(101), 'This is too long.'],
  ['a name with an emoji', 'Bruce 🚀', 'Remove emoji or special characters.'],
])('explains why it refuses %s', (_description, name, message) => {
  render(<EditDisplayNameDialog currentName="Bruce Wayne" onClose={vi.fn()} onUpdated={vi.fn()} />)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  fireEvent.change(screen.getByRole('textbox', { name: /Display name/ }), {
    target: { value: name },
  })
  expect(screen.getByRole('alert')).toHaveTextContent(message)
  expect(screen.getByRole('button', { name: 'Save name' })).toBeDisabled()
})
