import { requireCreated } from '@/test/requireCreated'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ResourceForm } from './ResourceForm'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany } from '@/test/fixtures'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'

const addResource = useStore.getState().addResource
const updateResource = useStore.getState().updateResource

beforeEach(async () => {
  await resetStoreWithCompany()
  getStubPlanningTransport().setToday('2026-06-01')
  await useStore.getState().refreshPlanning({ fresh: true })
})

afterEach(() => {
  useStore.setState({ addResource, updateResource })
  cleanup()
})

describe('ResourceForm', () => {
  it('rejects a person name with fewer than two letters or digits', () => {
    render(<ResourceForm kind="person" onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'B' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Use at least 2 letters or numbers.')
    expect(useStore.getState().data.resources).toEqual([])
  })

  it('shows availability dates for people only', () => {
    const person = render(<ResourceForm kind="person" onClose={vi.fn()} />)
    expect(screen.getByLabelText('Start date')).toHaveAttribute('type', 'date')
    expect(screen.getByLabelText('End date')).toHaveAttribute('type', 'date')
    person.unmount()

    const placeholder = render(<ResourceForm kind="placeholder" onClose={vi.fn()} />)
    expect(screen.queryByLabelText('Start date')).not.toBeInTheDocument()
    placeholder.unmount()

    render(<ResourceForm kind="external" onClose={vi.fn()} />)
    expect(screen.queryByLabelText('Start date')).not.toBeInTheDocument()
  })

  it('saves availability dates and preserves existing avatar URL on metadata edits', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<ResourceForm kind="person" onClose={onClose} />)

    await user.type(screen.getByLabelText('Name'), 'Barbara Gordon')
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-09-10' } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-09-11' } })
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-09-14' } })
    expect(screen.getByLabelText('End date')).toHaveValue('2026-09-14')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClose).toHaveBeenCalledOnce()

    const resource = await requireCreated(
      useStore.getState().addResource({
        kind: 'person',
        name: 'Dinah Lance',
        jobTitle: 'Designer',
        avatarUrl: 'https://images.example/dinah.png',
        employmentType: 'permanent',
        engagement: 'studio',
        workingHoursPerDay: 8,
        workingDays: [1, 2, 3, 4, 5],
        halfDays: [],
        color: '#737373',
      })
    )
    cleanup()
    render(<ResourceForm resource={resource} onClose={vi.fn()} />)
    await user.clear(screen.getByLabelText('Job title'))
    await user.type(screen.getByLabelText('Job title'), 'Design lead')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      useStore.getState().data.resources.find((candidate) => candidate.id === resource.id)
    ).toMatchObject({
      jobTitle: 'Design lead',
      avatarUrl: 'https://images.example/dinah.png',
    })
  })
})
