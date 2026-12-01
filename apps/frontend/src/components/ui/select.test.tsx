import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'

function AssigneeSelect(props: React.ComponentProps<typeof Select>) {
  return (
    <Select
      items={[
        { value: 'res-1', label: 'Bruce Wayne' },
        { value: 'res-2', label: 'Diana Prince' },
      ]}
      {...props}
    >
      <SelectTrigger aria-label="Assignee">
        <SelectValue placeholder="Choose a person" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="res-1">Bruce Wayne</SelectItem>
        <SelectItem value="res-2">Diana Prince</SelectItem>
      </SelectContent>
    </Select>
  )
}

describe('Select labels and values', () => {
  it('displays the label for an uncontrolled initial value', () => {
    render(<AssigneeSelect defaultValue="res-1" />)
    expect(screen.getByRole('combobox', { name: 'Assignee' })).toHaveTextContent('Bruce Wayne')
    expect(screen.getByRole('combobox')).not.toHaveTextContent('res-1')
  })

  it('updates an uncontrolled label and sends the raw selected identity', async () => {
    const user = userEvent.setup({ delay: null })
    const change = vi.fn()
    render(<AssigneeSelect defaultValue="res-1" onValueChange={change} />)
    const trigger = screen.getByRole('combobox')
    trigger.focus()
    await user.keyboard('{ArrowDown}')
    await user.click(await screen.findByRole('option', { name: 'Diana Prince' }))
    expect(change.mock.calls[0]?.[0]).toBe('res-2')
    expect(trigger).toHaveTextContent('Diana Prince')
    expect(trigger).not.toHaveTextContent('res-2')
  })

  it('retains the controlled label until its owner supplies the new value', async () => {
    const user = userEvent.setup({ delay: null })
    const change = vi.fn()
    const { rerender } = render(<AssigneeSelect value="res-1" onValueChange={change} />)
    const trigger = screen.getByRole('combobox')
    expect(trigger).toHaveTextContent('Bruce Wayne')
    trigger.focus()
    await user.keyboard('{ArrowDown}')
    await user.click(await screen.findByRole('option', { name: 'Diana Prince' }))
    expect(change.mock.calls[0]?.[0]).toBe('res-2')
    expect(trigger).toHaveTextContent('Bruce Wayne')
    rerender(<AssigneeSelect value="res-2" onValueChange={change} />)
    await waitFor(() => expect(trigger).toHaveTextContent('Diana Prince'))
    expect(trigger).not.toHaveTextContent('res-2')
  })

  it('displays the placeholder when no value is set', () => {
    render(<AssigneeSelect />)
    expect(screen.getByRole('combobox')).toHaveTextContent('Choose a person')
  })
})
