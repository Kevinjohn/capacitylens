import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'

function SchedulingDialogs() {
  return (
    <Dialog>
      <DialogTrigger>Schedule work</DialogTrigger>
      <DialogContent>
        <DialogTitle>Schedule work</DialogTitle>
        <Select
          items={[
            { value: 'res-1', label: 'Bruce Wayne' },
            { value: 'res-2', label: 'Diana Prince' },
          ]}
          defaultValue="res-1"
        >
          <SelectTrigger aria-label="Assignee">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="res-1">Bruce Wayne</SelectItem>
            <SelectItem value="res-2">Diana Prince</SelectItem>
          </SelectContent>
        </Select>
        <Dialog>
          <DialogTrigger>Choose a resource</DialogTrigger>
          <DialogContent>
            <DialogTitle>Choose a resource</DialogTitle>
            <button>Resource details</button>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}

describe('dialog scroll locking under the application CSP', () => {
  it('opens a nested Select with the pointer', async () => {
    const user = userEvent.setup()
    render(<SchedulingDialogs />)
    await user.click(screen.getByRole('button', { name: 'Schedule work' }))
    const assignee = screen.getByRole('combobox', { name: 'Assignee' })
    await waitFor(() => expect(assignee).toHaveFocus())
    await user.click(assignee)
    expect(await screen.findByRole('option', { name: 'Diana Prince' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(assignee).toHaveFocus())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(document.body.style.overflowY).not.toBe('hidden'))
  })

  it('locks scrolling through nested Select and Dialog journeys without injecting styles', async () => {
    const user = userEvent.setup()
    const originalBodyOverflow = document.body.style.overflowY
    const originalHtmlOverflow = document.documentElement.style.overflowY
    const styleCount = document.querySelectorAll('style').length
    const { unmount } = render(<SchedulingDialogs />)
    const opener = screen.getByRole('button', { name: 'Schedule work' })
    await user.click(opener)
    expect(screen.getByRole('dialog', { name: 'Schedule work' })).toBeInTheDocument()
    expect(getComputedStyle(document.body).overflowY).toBe('hidden')
    expect(document.querySelectorAll('style')).toHaveLength(styleCount)
    const assignee = screen.getByRole('combobox', { name: 'Assignee' })
    expect(assignee).toHaveTextContent('Bruce Wayne')
    expect(assignee).not.toHaveTextContent('res-1')
    await waitFor(() => expect(assignee).toHaveFocus())
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Diana Prince' })).toBeInTheDocument()
    expect(document.querySelectorAll('style')).toHaveLength(styleCount)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Schedule work' })).toBeInTheDocument()
    expect(assignee).toHaveFocus()
    expect(getComputedStyle(document.body).overflowY).toBe('hidden')
    const nestedOpener = screen.getByRole('button', { name: 'Choose a resource' })
    await user.click(nestedOpener)
    expect(screen.getByRole('dialog', { name: 'Choose a resource' })).toBeInTheDocument()
    expect(getComputedStyle(document.body).overflowY).toBe('hidden')
    expect(document.querySelectorAll('style')).toHaveLength(styleCount)
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Choose a resource' })).not.toBeInTheDocument()
    )
    expect(screen.getByRole('dialog', { name: 'Schedule work' })).toBeInTheDocument()
    await waitFor(() => expect(nestedOpener).toHaveFocus())
    expect(getComputedStyle(document.body).overflowY).toBe('hidden')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(opener).toHaveFocus())
    await waitFor(() => expect(document.body.style.overflowY).toBe(originalBodyOverflow))
    expect(document.documentElement.style.overflowY).toBe(originalHtmlOverflow)
    expect(document.querySelectorAll('style')).toHaveLength(styleCount)
    unmount()
    await waitFor(() => expect(document.body.style.overflowY).toBe(originalBodyOverflow))
    expect(document.documentElement.style.overflowY).toBe(originalHtmlOverflow)
  })
})
