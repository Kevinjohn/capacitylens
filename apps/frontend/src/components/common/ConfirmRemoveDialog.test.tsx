import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '@/store/useStore'
import { createDeferred } from '@/test/createDeferred'
import { ConfirmRemoveDialog } from './ConfirmRemoveDialog'

function renderConfirmation(
  remove: (name: string) => Promise<unknown>,
  removal: 'delete' | 'archive' = 'delete'
) {
  function Host() {
    const [open, setOpen] = useState(true)
    return (
      open && (
        <ConfirmRemoveDialog
          item="Selina Kyle"
          removal={removal}
          title="Remove Selina Kyle?"
          message="Confirm this change."
          remove={remove}
          onClose={() => setOpen(false)}
        />
      )
    )
  }
  render(<Host />)
  return userEvent.setup()
}

afterEach(() => {
  useStore.getState().setNotice(null)
})

describe('ConfirmRemoveDialog', () => {
  it.each(['Cancel', 'Escape'])('can close with %s after a refused delete', async (dismissal) => {
    const remove = vi.fn().mockRejectedValueOnce(new Error('Selina Kyle cannot be deleted.'))
    const user = renderConfirmation(remove)
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(remove).toHaveBeenCalledExactlyOnceWith('Selina Kyle')
    expect(useStore.getState().notice).toEqual({
      message: 'Selina Kyle cannot be deleted.',
      tone: 'error',
    })
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    if (dismissal === 'Cancel') {
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
    } else {
      await user.keyboard('{Escape}')
    }
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('excludes duplicate deletes and dismissal while the delete is pending', async () => {
    const pending = createDeferred<void>()
    const remove = vi.fn(() => pending.promise)
    const user = renderConfirmation(remove)
    const deleteButton = screen.getByRole('button', { name: 'Delete' })
    const cancelButton = screen.getByRole('button', { name: 'Cancel' })

    await user.dblClick(deleteButton)
    expect(deleteButton).toBeDisabled()
    expect(cancelButton).toBeDisabled()
    await user.click(cancelButton)
    await user.keyboard('{Escape}')
    expect(remove).toHaveBeenCalledExactlyOnceWith('Selina Kyle')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    await act(async () => pending.resolve(undefined))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('allows a new delete request after a refusal and closes on success', async () => {
    const remove = vi
      .fn()
      .mockRejectedValueOnce(new Error('Selina Kyle cannot be deleted.'))
      .mockResolvedValueOnce(undefined)
    const user = renderConfirmation(remove)
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(remove.mock.calls).toEqual([['Selina Kyle'], ['Selina Kyle']])
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('closes on archive without waiting for the request to finish', async () => {
    const pending = createDeferred<void>()
    const remove = vi.fn(() => pending.promise)
    const user = renderConfirmation(remove, 'archive')

    await user.click(screen.getByRole('button', { name: 'Archive' }))

    expect(remove).toHaveBeenCalledExactlyOnceWith('Selina Kyle')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    pending.resolve(undefined)
  })
})
