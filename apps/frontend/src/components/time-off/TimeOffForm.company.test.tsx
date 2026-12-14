import { requireCreated } from '@/test/requireCreated'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render as renderTestingLibrary, screen } from '@testing-library/react'
import { TimeOffForm } from './TimeOffForm'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany, setPlaceholdersEnabled, WORKDAYS } from '@/test/fixtures'
import { OwnerPermissions } from '@/test/ownerPermissions'

const render = (ui: Parameters<typeof renderTestingLibrary>[0]) =>
  renderTestingLibrary(ui, { wrapper: OwnerPermissions })

const personDraft = {
  kind: 'person' as const,
  name: 'Bruce Wayne',
  jobTitle: 'Director',
  employmentType: 'permanent' as const,
  engagement: 'studio' as const,
  workingHoursPerDay: 8,
  workingDays: WORKDAYS,
  halfDays: [],
  color: '#111',
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-06-03T12:00:00.000Z'))
  await resetStoreWithCompany()
  await setPlaceholdersEnabled({ on: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('TimeOffForm personal assignee', () => {
  it('advances an earlier end and keeps a later holiday end chosen first', async () => {
    await useStore.getState().addResource(personDraft)
    render(<TimeOffForm onClose={() => {}} />)
    const start = screen.getByLabelText('Start')
    const end = screen.getByLabelText('End')

    fireEvent.change(start, { target: { value: '2026-11-09' } })
    expect(end).toHaveValue('2026-11-09')
    expect(screen.getByTestId('time-off-duration')).toHaveTextContent('1 calendar day')

    fireEvent.change(end, { target: { value: '2026-11-20' } })
    fireEvent.change(start, { target: { value: '2026-11-16' } })
    expect(end).toHaveValue('2026-11-20')
    expect(screen.getByTestId('time-off-duration')).toHaveTextContent('5 calendar days')
  })

  it('shows the inclusive calendar-day duration beneath the date range', async () => {
    await useStore.getState().addResource(personDraft)
    render(<TimeOffForm defaults={{ startDate: '2026-06-03' }} onClose={() => {}} />)

    expect(screen.getByTestId('time-off-duration')).toHaveTextContent('1 calendar day')
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '2026-06-05' } })
    expect(screen.getByTestId('time-off-duration')).toHaveTextContent('3 calendar days')

    fireEvent.change(screen.getByLabelText('End'), { target: { value: '2026-06-02' } })
    expect(screen.queryByTestId('time-off-duration')).not.toBeInTheDocument()
  })

  it('lists only resources and keeps all personal time-off types', async () => {
    await useStore.getState().addResource(personDraft)
    render(<TimeOffForm onClose={() => {}} />)

    const resourcePicker = screen.getByLabelText('Resource')
    expect(resourcePicker).toHaveTextContent('Select resource')
    expect(resourcePicker).not.toHaveTextContent('Everyone')

    fireEvent.keyDown(resourcePicker, { key: 'ArrowDown' })
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Bruce Wayne',
    ])
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.keyDown(screen.getByLabelText('Type'), { key: 'ArrowDown' })
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Holiday',
      'Sick',
      'Unpaid',
      'Other',
    ])
  })

  it('still rejects an external resource seeded outside the picker', async () => {
    const external = await requireCreated(
      useStore.getState().addResource({
        ...personDraft,
        kind: 'external',
        name: 'Kord Industries',
        jobTitle: 'Partner studio',
      })
    )
    render(<TimeOffForm defaults={{ resourceId: external.id }} onClose={() => {}} />)

    fireEvent.keyDown(screen.getByLabelText('Resource'), { key: 'ArrowDown' })
    expect(screen.queryByRole('option', { name: 'Kord Industries' })).not.toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent(/choose a resource/i)
    expect(useStore.getState().data.timeOff).toHaveLength(0)
  })

  it('rejects a five-digit year as a date error', async () => {
    const resource = await requireCreated(useStore.getState().addResource(personDraft))
    render(<TimeOffForm defaults={{ resourceId: resource.id }} onClose={() => {}} />)

    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '20260-06-03' } })
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '20260-06-05' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a valid date with a four-digit year.'
    )
    expect(screen.getByLabelText('Start')).toHaveAttribute('aria-invalid', 'true')
    expect(useStore.getState().data.timeOff).toHaveLength(0)
  })
})
