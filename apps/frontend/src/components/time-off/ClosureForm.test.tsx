import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render as renderTestingLibrary, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { ClosureForm } from './ClosureForm'
import { OwnerPermissions } from '@/test/ownerPermissions'

const render = (ui: Parameters<typeof renderTestingLibrary>[0]) =>
  renderTestingLibrary(ui, { wrapper: OwnerPermissions })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-06-03T12:00:00.000Z'))
  await resetStoreWithCompany()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ClosureForm', () => {
  it('rejects an empty required name', () => {
    render(<ClosureForm onClose={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a closure name.')
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(useStore.getState().data.closures).toHaveLength(0)
  })

  it('rejects a name with fewer than two letters or digits', () => {
    render(<ClosureForm onClose={() => {}} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'X.' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Use at least 2 letters or numbers.')
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(useStore.getState().data.closures).toHaveLength(0)
  })

  it('rejects an end date before the start date', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<ClosureForm onClose={() => {}} />)

    await user.type(screen.getByLabelText('Name'), 'Summer shutdown')
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-08-10' } })
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '2026-08-08' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent('End date cannot be before the start date.')
    expect(screen.getByLabelText('Start')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('End')).toHaveAttribute('aria-invalid', 'true')
    expect(useStore.getState().data.closures).toHaveLength(0)
  })

  it('rejects a five-digit year as a date error', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<ClosureForm onClose={() => {}} />)

    await user.type(screen.getByLabelText('Name'), 'Summer shutdown')
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '20260-08-10' } })
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '20260-08-12' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a valid date with a four-digit year.'
    )
    expect(screen.getByLabelText('Start')).toHaveAttribute('aria-invalid', 'true')
    expect(useStore.getState().data.closures).toHaveLength(0)
  })

  it('stores only the trimmed name and inclusive dates', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onClose = vi.fn()
    render(<ClosureForm onClose={onClose} />)

    await user.type(screen.getByLabelText('Name'), '  Christmas shutdown  ')
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-12-24' } })
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '2026-12-27' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(useStore.getState().data.closures[0]).toMatchObject({
      name: 'Christmas shutdown',
      startDate: '2026-12-24',
      endDate: '2026-12-27',
    })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('saves immediately when only the start date is in the past', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onClose = vi.fn()
    render(<ClosureForm onClose={onClose} />)

    await user.type(screen.getByLabelText('Name'), 'Spring break')
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-06-01' } })
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '2026-06-03' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      screen.queryByText('The end date is in the past. Was that intentional?')
    ).not.toBeInTheDocument()
    expect(useStore.getState().data.closures[0]).toMatchObject({
      name: 'Spring break',
      startDate: '2026-06-01',
      endDate: '2026-06-03',
    })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('asks for confirmation before saving a closure whose end date is in the past', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onClose = vi.fn()
    render(<ClosureForm onClose={onClose} />)

    await user.type(screen.getByLabelText('Name'), 'May bank holiday')
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '2026-05-25' } })
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '2026-05-25' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      screen.getByText('The end date is in the past. Was that intentional?')
    ).toBeInTheDocument()
    expect(useStore.getState().data.closures).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'No' }))
    expect(
      screen.queryByText('The end date is in the past. Was that intentional?')
    ).not.toBeInTheDocument()
    expect(useStore.getState().data.closures).toHaveLength(0)
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))

    expect(useStore.getState().data.closures[0]).toMatchObject({
      name: 'May bank holiday',
      startDate: '2026-05-25',
      endDate: '2026-05-25',
    })
    expect(onClose).toHaveBeenCalledOnce()
  })
})
