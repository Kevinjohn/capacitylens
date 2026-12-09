import { requireCreated } from '@/test/requireCreated'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PermissionContext } from '@/auth/permissionContext'
import { resetStoreWithCompany, WORKDAYS } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { TimeOffForm } from './TimeOffForm'
import type { ReactElement } from 'react'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'
import { queueTimeOffRepeatResponse } from '@/test/planning/queuePlanningTestKit'
import { permissionValue } from '@/test/permissionGrants'

function render(ui: ReactElement) {
  return rtlRender(
    <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
      {ui}
    </PermissionContext.Provider>
  )
}

const resourceDraft = {
  kind: 'person' as const,
  name: 'Bruce Wayne',
  jobTitle: 'Director',
  employmentType: 'permanent' as const,
  engagement: 'studio' as const,
  workingHoursPerDay: 8,
  workingDays: WORKDAYS,
  halfDays: [],
  color: '#111111',
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-15T12:00:00.000Z'))
  await resetStoreWithCompany()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function renderCreateForm(startDate = '2026-01-30', endDate = startDate, onClose = vi.fn()) {
  const resource = await requireCreated(useStore.getState().addResource(resourceDraft))
  render(
    <TimeOffForm defaults={{ resourceId: resource.id, startDate, endDate }} onClose={onClose} />
  )
  return { resource, onClose }
}

async function chooseRepeat(optionName: string): Promise<void> {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  queueTimeOffRepeatResponse()
  const repeat = screen.getByLabelText('Repeat')
  await user.click(repeat)
  await user.click(await screen.findByRole('option', { name: optionName }))
}

describe('TimeOffForm repeat creation', () => {
  it('offers the finite repeat choices only while creating', async () => {
    const { resource } = await renderCreateForm()

    expect(screen.getByTestId('timeoff-repeat')).toHaveTextContent('Doesn’t repeat')
    fireEvent.keyDown(screen.getByLabelText('Repeat'), { key: 'ArrowDown' })
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Doesn’t repeat',
      'Weekly',
      'Every 2 weeks',
      'Every 3 weeks',
      'Every 4 weeks',
      'Monthly on day 30',
      'Monthly on the last Friday',
    ])

    fireEvent.keyDown(document, { key: 'Escape' })
    const existing = await requireCreated(
      useStore.getState().addTimeOff({
        resourceId: resource.id,
        startDate: '2026-01-30',
        endDate: '2026-01-30',
        type: 'holiday',
      })
    )
    cleanup()
    render(<TimeOffForm timeOff={existing} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Edit time off' })).not.toHaveTextContent('Repeat')
  })

  it('suggests the final day of the twelfth calendar month and follows start edits until manually changed', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await renderCreateForm()
    await chooseRepeat('Weekly')

    const cutoff = screen.getByTestId('timeoff-repeat-until')
    expect(cutoff).toHaveValue('2026-12-31')
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-02-06' } })
    expect(cutoff).toHaveValue('2027-01-31')

    await user.clear(cutoff)
    await user.type(cutoff, '2026-10-31')
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-03-06' } })
    expect(cutoff).toHaveValue('2026-10-31')
  })

  it('restores an untouched cutoff suggestion after repetition is enabled with a blank start', async () => {
    await renderCreateForm()
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '' } })
    await chooseRepeat('Weekly')
    expect(screen.getByTestId('timeoff-repeat-until')).toHaveValue('')

    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-02-06' } })
    expect(screen.getByTestId('timeoff-repeat-until')).toHaveValue('2027-01-31')
  })
  it('previews and saves exactly twelve last Fridays without an anniversary-window thirteenth', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { resource, onClose } = await renderCreateForm()
    await chooseRepeat('Monthly on the last Friday')

    const preview = screen.getByTestId('timeoff-repeat-preview')
    expect(preview).toHaveTextContent('12 entries')
    expect(preview).toHaveTextContent('25 Dec 2026')
    expect(preview).toHaveTextContent('Each entry can be edited or deleted separately.')
    const ranges = screen.getByTestId('timeoff-repeat-ranges')
    await user.click(screen.getByText('Show all dates'))
    expect(ranges).toHaveTextContent('30 Jan 2026')
    expect(ranges).toHaveTextContent('25 Dec 2026')
    expect(ranges).not.toHaveTextContent('29 Jan 2027')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(useStore.getState().data.timeOff).toHaveLength(12))
    const saved = useStore
      .getState()
      .data.timeOff.filter((entry) => entry.resourceId === resource.id)
    expect(saved).toHaveLength(12)
    // The form sends the first entry and the pattern; the server places the other eleven and mints their ids.
    const sent = getStubPlanningTransport().calls.at(-1)
    expect(sent).toEqual({
      operation: 'timeOff.repeat',
      timeOff: {
        id: saved[0]?.id,
        resourceId: resource.id,
        startDate: '2026-01-30',
        endDate: '2026-01-30',
        type: 'holiday',
      },
      repeat: { pattern: { kind: 'monthly-last-weekday' }, until: '2026-12-31' },
    })
    expect(sent).not.toHaveProperty('occurrenceIds')
    expect(saved.map(({ startDate }) => startDate)).toEqual([
      '2026-01-30',
      '2026-02-27',
      '2026-03-27',
      '2026-04-24',
      '2026-05-29',
      '2026-06-26',
      '2026-07-31',
      '2026-08-28',
      '2026-09-25',
      '2026-10-30',
      '2026-11-27',
      '2026-12-25',
    ])
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('preserves an inclusive multi-day calendar span and copies an authorised note', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await renderCreateForm('2026-03-27', '2026-03-29')
    await user.type(screen.getByLabelText('Note'), '  Family trip  ')
    await chooseRepeat('Monthly on the last Friday')

    expect(screen.getByTestId('timeoff-repeat-preview')).toHaveTextContent('26 – 28 Feb 2027')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(useStore.getState().data.timeOff).toHaveLength(12))
    const saved = useStore.getState().data.timeOff
    expect(saved).toHaveLength(12)
    expect(saved.at(-1)).toMatchObject({
      startDate: '2027-02-26',
      endDate: '2027-02-28',
      note: 'Family trip',
    })
    expect(saved.every((entry) => entry.note === 'Family trip')).toBe(true)
  })
  it('rejects a non-last-weekday anchor, then unlocks submission after correction', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await renderCreateForm('2026-01-23')
    await chooseRepeat('Monthly on the last Friday')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/start must be the last Friday/i)
    expect(screen.getByLabelText('Start')).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => expect(screen.getByLabelText('Start')).toHaveFocus())
    expect(useStore.getState().data.timeOff).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-01-30' } })
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '2026-01-30' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(useStore.getState().data.timeOff).toHaveLength(12))
  })

  it('explains a cutoff that permits only the original entry and keeps the form open', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onClose } = await renderCreateForm()
    await chooseRepeat('Weekly')
    const cutoff = screen.getByLabelText('Repeat until')
    await user.clear(cutoff)
    await user.type(cutoff, '2026-02-05')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/at least two entries/i)
    expect(cutoff).toHaveAttribute('aria-invalid', 'true')
    expect(onClose).not.toHaveBeenCalled()
    expect(useStore.getState().data.timeOff).toHaveLength(0)
  })

  it('rejects a cutoff after the twelve-calendar-month horizon', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await renderCreateForm()
    await chooseRepeat('Weekly')
    fireEvent.change(screen.getByLabelText('Repeat until'), { target: { value: '2027-01-01' } })

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/cannot be later than 2026-12-31/i)
    expect(screen.getByLabelText('Repeat until')).toHaveFocus()
    expect(useStore.getState().data.timeOff).toHaveLength(0)
  })

  it('rejects the whole draft when a generated multi-day end exceeds the date domain', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await renderCreateForm('9999-11-30', '9999-12-31')
    await chooseRepeat('Monthly on the last Tuesday')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/would exceed 31 December 9999/i)
    expect(useStore.getState().data.timeOff).toHaveLength(0)
  })
  it('guards re-entrant submission of one accepted batch', async () => {
    const { onClose } = await renderCreateForm()
    await chooseRepeat('Monthly on the last Friday')
    const form = screen.getByRole('dialog', { name: 'Add time off' }).querySelector('form')
    if (!form) throw new Error('Expected the time-off form element.')

    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(useStore.getState().data.timeOff).toHaveLength(12))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('releases the submit guard after an asynchronous store rejection', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const addRepeated = vi.spyOn(useStore.getState(), 'addRepeatedTimeOff')
    addRepeated.mockImplementationOnce(async () => {
      throw new Error('Temporary store refusal')
    })
    const { onClose } = await renderCreateForm()
    await chooseRepeat('Monthly on the last Friday')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Temporary store refusal')
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(useStore.getState().data.timeOff).toHaveLength(12))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
  it('never renders or copies notes for a role without note access', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const resource = await requireCreated(useStore.getState().addResource(resourceDraft))
    render(
      <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
        <TimeOffForm
          defaults={{ resourceId: resource.id, startDate: '2026-01-30', endDate: '2026-01-30' }}
          onClose={() => {}}
        />
      </PermissionContext.Provider>
    )
    expect(screen.queryByLabelText('Note')).not.toBeInTheDocument()
    await chooseRepeat('Monthly on the last Friday')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(useStore.getState().data.timeOff).toHaveLength(12))
    expect(useStore.getState().data.timeOff.every((entry) => entry.note === null)).toBe(true)
  })

  it('asks for confirmation before saving time off whose end date is in the past', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onClose } = await renderCreateForm('2026-01-10', '2026-01-12')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      screen.getByText('The end date is in the past. Was that intentional?')
    ).toBeInTheDocument()
    expect(useStore.getState().data.timeOff).toHaveLength(0)
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'No' }))
    expect(
      screen.queryByText('The end date is in the past. Was that intentional?')
    ).not.toBeInTheDocument()
    expect(useStore.getState().data.timeOff).toHaveLength(0)
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))

    await waitFor(() => expect(useStore.getState().data.timeOff).toHaveLength(1))
    expect(useStore.getState().data.timeOff[0]).toMatchObject({
      startDate: '2026-01-10',
      endDate: '2026-01-12',
    })
    expect(onClose).toHaveBeenCalledOnce()
  })
})
