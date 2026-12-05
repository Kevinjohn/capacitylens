import { loadPlanningData } from '@/test/fixtures'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FormDialog, ConfirmDialog, ColorField, SegmentedControl } from './ui'
import { useStore } from '@/store/useStore'
import { resolveColorName } from '@/lib/palette'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'

beforeEach(() => {
  loadPlanningData(createEmptyAppData())
  useStore.getState().clearFilters()
  useStore.setState({ dirtyForm: false, dirtyFormSources: new Set() })
})

function getRequiredElement<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) {
    throw new Error(`Expected ${selector} to match an element`)
  }
  return element
}

describe('FormDialog', () => {
  it('renders with the given title as dialog label', () => {
    render(
      <FormDialog title="My Dialog" onClose={vi.fn()}>
        <p>Content</p>
      </FormDialog>
    )
    expect(screen.getByRole('dialog', { name: 'My Dialog' })).toHaveClass(
      'bg-popover',
      'grid-cols-[minmax(0,1fr)]'
    )
    expect(screen.getByRole('dialog', { name: 'My Dialog' })).not.toHaveClass('bg-background')
    expect(screen.getByText('Content').parentElement).toHaveClass('min-w-0')
  })

  it('exposes the title as a navigable heading (aria-labelledby)', () => {
    render(
      <FormDialog title="Heady" onClose={vi.fn()}>
        <p>Body</p>
      </FormDialog>
    )
    expect(screen.getByRole('heading', { name: 'Heady' })).toBeInTheDocument()
  })

  it('calls onClose when Escape is pressed', () => {
    const onClose = vi.fn()
    render(
      <FormDialog title="Esc FormDialog" onClose={onClose}>
        <p>Body</p>
      </FormDialog>
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })
  it('closes when the backdrop is clicked', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <FormDialog title="Backdrop FormDialog" onClose={onClose}>
        <p>Inner</p>
      </FormDialog>
    )
    const backdrop = getRequiredElement<HTMLElement>(document, '[data-slot="dialog-overlay"]')
    await user.click(backdrop)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it.each([
    ['right-click', { button: 2 }],
    ['macOS ctrl-click', { button: 0, ctrlKey: true }],
  ])('does not treat a %s on the backdrop as a dismissal', async (_gesture, pointer) => {
    const onClose = vi.fn()
    render(
      <FormDialog title="Context menu FormDialog" onClose={onClose}>
        <p>Inner</p>
      </FormDialog>
    )

    const backdrop = getRequiredElement<HTMLElement>(document, '[data-slot="dialog-overlay"]')
    fireEvent.pointerDown(backdrop, { pointerType: 'mouse', ...pointer })

    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not close when its content is clicked', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <FormDialog title="Backdrop FormDialog" onClose={onClose}>
        <p>Inner</p>
      </FormDialog>
    )
    await user.click(screen.getByText('Inner'))
    expect(onClose).not.toHaveBeenCalled()
  })
  it('refuses an accidental backdrop/Escape dismissal once a field is edited', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <FormDialog title="Dirty FormDialog" onClose={onClose}>
        <input aria-label="field" />
      </FormDialog>
    )

    fireEvent.input(screen.getByLabelText('field'), { target: { value: 'x' } })
    const backdrop = getRequiredElement<HTMLElement>(document, '[data-slot="dialog-overlay"]')
    await user.click(backdrop)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('guards an Escape that immediately follows an edit', () => {
    const onClose = vi.fn()
    render(
      <FormDialog title="Immediate Escape" onClose={onClose}>
        <input aria-label="edited field" />
      </FormDialog>
    )

    fireEvent.input(screen.getByLabelText('edited field'), {
      target: { value: 'x' },
    })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('follows a controlled dirty prop so reverting edits clears the dismissal guard and global dirty state', () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <FormDialog title="Controlled Dirty" onClose={onClose} dirty={false}>
        <input aria-label="field" />
      </FormDialog>
    )

    fireEvent.input(screen.getByLabelText('field'), { target: { value: 'changed' } })
    rerender(
      <FormDialog title="Controlled Dirty" onClose={onClose} dirty={true}>
        <input aria-label="field" />
      </FormDialog>
    )
    expect(useStore.getState().dirtyForm).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()

    rerender(
      <FormDialog title="Controlled Dirty" onClose={onClose} dirty={false}>
        <input aria-label="field" />
      </FormDialog>
    )
    expect(useStore.getState().dirtyForm).toBe(false)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })
  it('keeps one editor globally dirty while a clean overlapping FormDialog mounts and unmounts', () => {
    type DialogsOptions = { showCleanOverlay: boolean }
    const dialogs = ({ showCleanOverlay }: DialogsOptions) => (
      <>
        <FormDialog key="editor" title="Dirty editor" onClose={vi.fn()}>
          <input aria-label="edited field" />
        </FormDialog>
        {showCleanOverlay && (
          <FormDialog key="overlay" title="Clean overlay" onClose={vi.fn()} warnOnDirty={false}>
            <p>Hint only</p>
          </FormDialog>
        )}
      </>
    )
    const { rerender, unmount } = render(dialogs({ showCleanOverlay: false }))

    fireEvent.input(screen.getByLabelText('edited field'), {
      target: { value: 'unsaved' },
    })
    expect(useStore.getState().dirtyForm).toBe(true)

    rerender(dialogs({ showCleanOverlay: true }))
    expect(screen.getByRole('dialog', { name: 'Clean overlay' })).toBeInTheDocument()
    expect(useStore.getState().dirtyForm).toBe(true)

    rerender(dialogs({ showCleanOverlay: false }))
    expect(screen.queryByRole('dialog', { name: 'Clean overlay' })).not.toBeInTheDocument()
    expect(useStore.getState().dirtyForm).toBe(true)

    unmount()
    expect(useStore.getState().dirtyForm).toBe(false)
  })
  it('treats clicking an aria-pressed toggle (e.g. WeekdayPicker) as a dirty edit', () => {
    const onClose = vi.fn()
    render(
      <FormDialog title="Toggle FormDialog" onClose={onClose}>
        <button type="button" aria-pressed={false}>
          Mon
        </button>
      </FormDialog>
    )
    // A button-driven toggle fires no input/change event, but the guard must still
    // catch it, otherwise editing working days then pressing Escape loses the change.
    fireEvent.click(screen.getByRole('button', { name: 'Mon' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not mark an explicitly-managed segmented control dirty when its value is unchanged', () => {
    const onClose = vi.fn()
    render(
      <FormDialog title="No-op segment" onClose={onClose}>
        <SegmentedControl
          value="week"
          onChange={vi.fn()}
          options={[
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
          ariaLabel="Zoom"
        />
      </FormDialog>
    )

    fireEvent.click(screen.getByRole('radio', { name: 'Week' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })
  it('renders the default gapped intent through the shared radio-group primitive', () => {
    render(
      <SegmentedControl
        value="week"
        onChange={vi.fn()}
        options={[
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
        ariaLabel="Zoom"
      />
    )

    const group = screen.getByRole('radiogroup', { name: 'Zoom' })
    expect(group).toHaveAttribute('data-variant', 'outline')
    expect(group).toHaveAttribute('data-geometry', 'gapped')
    expect(group).toHaveAttribute('data-size', 'md')
    expect(group).toHaveAttribute('data-density', 'default')
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveAttribute('data-checked')
  })

  it('renders connected full-width intent without changing radio semantics', () => {
    const options = [
      { value: 'first', label: 'First' },
      { value: 'middle', label: 'Middle' },
      { value: 'last', label: 'Last' },
    ]
    render(
      <SegmentedControl
        value="first"
        onChange={vi.fn()}
        options={options}
        ariaLabel="Positions"
        geometry="connected"
        fullWidth
      />
    )

    const group = screen.getByRole('radiogroup', { name: 'Positions' })
    expect(group).toHaveAttribute('data-geometry', 'connected')
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByRole('radio', { name: 'First' })).toHaveAttribute('data-checked')
  })
  it('round-trips numeric and string values that have the same display text', () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        value={1 as 1 | '1'}
        onChange={onChange}
        options={[
          { value: 1, label: 'Number one' },
          { value: '1', label: 'String one' },
        ]}
        ariaLabel="Mixed values"
      />
    )

    expect(screen.getByRole('radio', { name: 'Number one' })).toHaveAttribute('data-checked')
    fireEvent.click(screen.getByRole('radio', { name: 'String one' }))
    expect(onChange).toHaveBeenCalledWith('1')
  })

  it('does not mark an explicitly-managed colour picker dirty when the selected swatch is re-picked', () => {
    const onClose = vi.fn()
    const blue = '#2d75da'
    render(
      <FormDialog title="No-op colour" onClose={onClose}>
        <ColorField label="Colour" value={blue} onChange={vi.fn()} />
      </FormDialog>
    )

    fireEvent.click(screen.getByRole('button', { name: `Colour (${resolveColorName(blue)})` }))
    fireEvent.click(screen.getByRole('radio', { name: resolveColorName(blue) }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })
  it('renders optional footer', () => {
    render(
      <FormDialog title="Footer FormDialog" onClose={vi.fn()} footer={<span>Footer content</span>}>
        <p>Body</p>
      </FormDialog>
    )
    expect(screen.getByText('Footer content')).toBeInTheDocument()
  })

  it('returns focus to main when the opening control has been removed', async () => {
    const trigger = document.createElement('button')
    const main = document.createElement('main')
    document.body.append(trigger, main)
    trigger.focus()
    const { unmount } = render(
      <FormDialog title="Removed opener" onClose={() => {}}>
        <button>Close form</button>
      </FormDialog>
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close form' })).toHaveFocus())
    trigger.remove()
    unmount()
    await waitFor(() => expect(main).toHaveFocus())
    main.remove()
  })

  it('keeps focus stable and restores it when onClose identity churns mid-open', async () => {
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    trigger.focus()

    const body = (
      <>
        <button>First</button>
        <button>Second</button>
      </>
    )
    const { rerender, unmount } = render(
      <FormDialog title="Churn" onClose={() => {}}>
        {body}
      </FormDialog>
    )
    const first = screen.getByRole('button', { name: 'First' })
    const second = screen.getByRole('button', { name: 'Second' })
    await waitFor(() => expect(first).toHaveFocus())

    second.focus()

    rerender(
      <FormDialog title="Churn" onClose={() => {}}>
        {body}
      </FormDialog>
    )
    expect(document.activeElement).toBe(second)

    unmount()
    await waitFor(() => expect(trigger).toHaveFocus())
    trigger.remove()
  })

  it('does not pull focus back to the first control when another control is focused right after mount', async () => {
    render(
      <FormDialog title="Immediate second field" onClose={vi.fn()}>
        <input aria-label="First field" defaultValue="Initial" />
        <input aria-label="Second field" defaultValue="Existing" />
      </FormDialog>
    )
    const second = screen.getByLabelText('Second field')
    second.focus()

    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    expect(second).toHaveFocus()
  })
})

describe('ConfirmDialog', () => {
  it('renders title and message', () => {
    render(
      <ConfirmDialog
        title="Really delete?"
        message="This cannot be undone."
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    expect(screen.getByRole('alertdialog', { name: 'Really delete?' })).toHaveClass('bg-popover')
    expect(screen.getByRole('alertdialog', { name: 'Really delete?' })).not.toHaveClass(
      'bg-background'
    )
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument()
  })

  it('calls onConfirm when the confirm button is clicked', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog title="Confirm" message="Sure?" onConfirm={onConfirm} onCancel={onCancel} />
    )
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('calls onCancel when the Cancel button is clicked', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog title="Confirm" message="Sure?" onConfirm={onConfirm} onCancel={onCancel} />
    )
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('uses a custom confirmLabel', () => {
    render(
      <ConfirmDialog
        title="Remove?"
        message="This will remove it."
        confirmLabel="Remove"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument()
  })
})
