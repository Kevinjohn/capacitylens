import { it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render as renderTestingLibrary, screen, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TimeOffList } from './TimeOffList'
import { useStore } from '@/store/useStore'
import { WORKDAYS, resetStoreWithCompany, setPlaceholdersEnabled } from '@/test/fixtures'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
import type { Role } from '@capacitylens/shared/account/types'
import { MemoryRouter } from 'react-router'
import { requireCreated } from '@/test/requireCreated'

const render = (ui: Parameters<typeof renderTestingLibrary>[0], role: Role = 'owner') =>
  renderTestingLibrary(ui, {
    wrapper: ({ children }) => (
      <MemoryRouter>
        <PermissionContext.Provider value={permissionValue(role)}>
          {children}
        </PermissionContext.Provider>
      </MemoryRouter>
    ),
  })

const resourceDraft = {
  kind: 'person' as const,
  name: 'Alice',
  jobTitle: 'Designer',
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
  useStore.getState().clearFilters()
  await setPlaceholdersEnabled({ on: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('validates missing resource and reversed dates before saving time off', async () => {
  const user = userEvent.setup()
  await useStore.getState().addResource(resourceDraft)
  render(<TimeOffList />)

  await user.click(screen.getByRole('button', { name: 'Add time off' }))
  const dialog = screen.getByRole('dialog', { name: 'Add time off' })
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('alert')).toHaveTextContent(/choose a resource/i)

  fireEvent.keyDown(within(dialog).getByLabelText('Resource'), { key: 'ArrowDown' })
  await userEvent.click(screen.getByRole('option', { name: 'Alice' }))
  fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '2026-06-10' } })
  fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '2026-06-01' } })
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('alert')).toHaveTextContent(/end date cannot be before the start date/i)
  expect(useStore.getState().data.timeOff).toHaveLength(0)
})

it('creates and displays a time-off entry under its resource', async () => {
  const user = userEvent.setup()
  await useStore.getState().addResource(resourceDraft)
  render(<TimeOffList />)

  await user.click(screen.getByRole('button', { name: 'Add time off' }))
  const dialog = screen.getByRole('dialog', { name: 'Add time off' })
  fireEvent.keyDown(within(dialog).getByLabelText('Resource'), { key: 'ArrowDown' })
  await userEvent.click(screen.getByRole('option', { name: 'Alice' }))
  fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '2026-07-01' } })
  fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '2026-07-05' } })
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  expect(screen.queryByRole('dialog', { name: 'Add time off' })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Alice' })).toBeInTheDocument()
  expect(screen.getByTestId('timeoff-row')).toBeInTheDocument()
})

it.each([
  { role: 'owner', hasNote: true, warns: false },
  { role: 'editor', hasNote: true, warns: true },
  // The same words without a note: the dialog must not reveal that one exists.
  { role: 'editor', hasNote: false, warns: true },
] as const)(
  'before a delete, tells the $role what Undo cannot bring back (note stored: $hasNote)',
  async ({ role, hasNote, warns }) => {
    const user = userEvent.setup()
    const alice = requireCreated(await useStore.getState().addResource(resourceDraft))
    await useStore.getState().addTimeOff({
      resourceId: alice.id,
      startDate: '2026-07-01',
      endDate: '2026-07-05',
      type: 'holiday',
      ...(hasNote ? { note: 'Surgery' } : {}),
    })
    render(<TimeOffList />, role)

    await user.click(
      within(screen.getByTestId('timeoff-row')).getByRole('button', { name: /^Delete/ })
    )

    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(
      warns
        ? "Remove this time-off entry? If it has a note you can't see, Undo won't bring that note back."
        : 'Remove this time-off entry?'
    )
  }
)
