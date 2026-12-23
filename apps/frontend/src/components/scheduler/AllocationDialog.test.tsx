import { requireCreated } from '@/test/requireCreated'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AllocationDialog } from './AllocationDialog'
import { useStore } from '@/store/useStore'
import { makeResourceDraft } from '@/test/fixtures'
import { chooseOption } from '@/test/schedulerTestKit'
import {
  enableDays,
  person,
  resetAllocationDialogStore,
  renderAsOwner,
} from '@/test/allocationDialogTestKit'

beforeEach(async () => {
  await resetAllocationDialogStore()
})

describe('AllocationDialog', () => {
  it('creates an allocation for a person with selected project, activity and status', async () => {
    const resource = await requireCreated(
      useStore.getState().addResource(makeResourceDraft({ name: 'Bruce', color: '#2d75da' }))
    )
    const onClose = vi.fn()
    const user = userEvent.setup()

    renderAsOwner(
      <AllocationDialog
        kind="create"
        create={{ resourceId: resource.id, startDate: '2026-06-01', endDate: '2026-06-03' }}
        onClose={onClose}
      />
    )

    await chooseOption(user, 'Project', 'Ferris / Lightning')
    await chooseOption(user, 'Activity', 'Wireframes')
    const status = screen.getByRole('radiogroup', { name: 'Status' })
    await user.click(within(status).getByRole('radio', { name: 'Tentative' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(useStore.getState().data.allocations[0]).toMatchObject({
      resourceId: resource.id,
      activityId: 't1',
      startDate: '2026-06-01',
      endDate: '2026-06-03',
      status: 'tentative',
    })
  })

  it('defaults hourly load to half day when creation starts on a half day', async () => {
    const resource = await requireCreated(
      useStore
        .getState()
        .addResource({ ...person('Barbara'), workingDays: [1, 2, 3, 4, 5], halfDays: [2] })
    )

    renderAsOwner(
      <AllocationDialog
        kind="create"
        create={{ resourceId: resource.id, startDate: '2026-06-02', endDate: '2026-06-02' }}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByRole('combobox', { name: 'Hours / day' })).toHaveTextContent(
      '4 h - half day'
    )
  })

  it('edits and deletes an existing allocation', async () => {
    const resource = await requireCreated(
      useStore.getState().addResource(makeResourceDraft({ name: 'Diana', color: '#2d75da' }))
    )
    const allocation = await requireCreated(
      useStore.getState().addAllocation({
        resourceId: resource.id,
        activityId: 't1',
        startDate: '2026-06-01',
        endDate: '2026-06-03',
        hoursPerDay: 8,
        status: 'confirmed',
      })
    )
    const onClose = vi.fn()
    const user = userEvent.setup()

    const { unmount } = renderAsOwner(
      <AllocationDialog kind="edit" allocationId={allocation.id} onClose={onClose} />
    )

    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Kickoff sprint' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(useStore.getState().data.allocations[0]?.note).toBe('Kickoff sprint')

    // The schedule unmounts the dialog on close, so a reopened one reads the saved row's timestamp.
    unmount()
    renderAsOwner(<AllocationDialog kind="edit" allocationId={allocation.id} onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(useStore.getState().data.allocations).toHaveLength(0))
  })

  it('shows repeat options on create and hides repeat on edit', async () => {
    const resource = await requireCreated(
      useStore.getState().addResource(makeResourceDraft({ name: 'Clark', color: '#2d75da' }))
    )
    const { unmount } = renderAsOwner(
      <AllocationDialog
        kind="create"
        create={{ resourceId: resource.id, startDate: '2099-06-01', endDate: '2099-06-03' }}
        onClose={vi.fn()}
      />
    )

    const repeat = screen.getByRole('combobox', { name: 'Repeat' })
    fireEvent.keyDown(repeat, { key: 'ArrowDown' })
    await userEvent.click(screen.getByRole('option', { name: 'Weekly' }))
    expect(screen.getByLabelText('Repeat until')).toHaveValue('2099-08-31')
    unmount()

    const allocation = await requireCreated(
      useStore.getState().addAllocation({
        resourceId: resource.id,
        activityId: 't1',
        startDate: '2026-06-01',
        endDate: '2026-06-03',
        hoursPerDay: 8,
        status: 'confirmed',
      })
    )
    renderAsOwner(<AllocationDialog kind="edit" allocationId={allocation.id} onClose={vi.fn()} />)
    expect(screen.queryByRole('combobox', { name: 'Repeat' })).not.toBeInTheDocument()
  })

  it('adapts load controls for days and blocks scheduling modes', async () => {
    await enableDays()
    const resource = await requireCreated(
      useStore.getState().addResource(makeResourceDraft({ name: 'Hal', color: '#2d75da' }))
    )

    const { unmount } = renderAsOwner(
      <AllocationDialog
        kind="create"
        create={{ resourceId: resource.id, startDate: '2026-06-01', endDate: '2026-06-05' }}
        onClose={vi.fn()}
      />
    )
    expect(screen.getByLabelText('Days over')).toBeInTheDocument()
    expect(screen.getByLabelText('Days of work')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Hours / day' })).not.toBeInTheDocument()
    unmount()

    await useStore.getState().updateCompany('acct-test', { schedulingMode: 'blocks' })
    renderAsOwner(
      <AllocationDialog
        kind="create"
        create={{ resourceId: resource.id, startDate: '2026-06-01', endDate: '2026-06-03' }}
        onClose={vi.fn()}
      />
    )
    expect(screen.queryByLabelText('Days of work')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Hours / day' })).not.toBeInTheDocument()
  })
})
