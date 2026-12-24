import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { m } from '@/i18n'
import { addDaysISO } from '@capacitylens/shared/lib/dateMath'
import { MAX_HOURS_PER_DAY } from '@capacitylens/shared/types/entities'
import type {
  Allocation,
  AppData,
  Closure,
  Company,
  Resource,
  TimeOff,
} from '@capacitylens/shared/types/entities'
import type { DateRange, DragMode } from '@/lib/gestureMath'
import { buildUndoShortcut } from '@/lib/keyboardShortcuts'
import { useStore } from '@/store/useStore'
import {
  DEFAULT_COMPANY_ID as companyId,
  makeAllocation,
  makeAppData,
  makeBar,
  makeClosure,
  makeCompany,
  makeResource,
  makeTimeOff,
  resetStoreWithData,
} from '@/test/fixtures'
import { GEOM, indexAtClientX, renderWithOwnerAndTooltip } from '@/test/schedulerTestKit'
import { AllocationBar } from './AllocationBar'

// Each surface is driven the way a user drives it: pointer events for the preview and the drop, and
// arrow keys for the keyboard. June 2026 starts on a Monday, so 6 and 7 June are a weekend.

const DAY_WIDTH = 48
const LANE_HEIGHT = 60
const OWN_ROW = 'person'
const ROWS = [OWN_ROW, 'midweek', 'no-days', 'external', 'deleted']

const RESOURCES: Resource[] = [
  makeResource({ id: OWN_ROW, companyId }),
  makeResource({ id: 'midweek', companyId, workingDays: [2, 3, 4] }),
  makeResource({ id: 'no-days', companyId, workingDays: [] }),
  makeResource({ id: 'external', companyId, kind: 'external', workingDays: [] }),
]

interface Gesture {
  allocation: Partial<Allocation>
  mode: DragMode
  deltaDays: number
  /** The row the pointer is released on; the booking's own row when absent. */
  row?: string
}

interface Schedule {
  schedulingMode?: Company['schedulingMode']
  timeOff?: TimeOff[]
  closures?: Closure[]
}

const updateAllocation = vi.fn(() => Promise.resolve({}))
const reassignAllocation = vi.fn(() => Promise.resolve({}))
const storeActions = useStore.getState()

beforeEach(() => {
  vi.clearAllMocks()
  useStore.setState({ updateAllocation, reassignAllocation })
})

afterEach(() => {
  useStore.setState({
    updateAllocation: storeActions.updateAllocation,
    reassignAllocation: storeActions.reassignAllocation,
  })
})

const range = (startDate: string, endDate: string): DateRange => ({ startDate, endDate })

async function renderBar(
  overrides: Partial<Allocation>,
  { schedulingMode = 'hourly', timeOff = [], closures = [] }: Schedule = {}
) {
  const allocation = makeAllocation({ companyId, resourceId: OWN_ROW, ...overrides })
  const data: AppData = makeAppData({
    companies: [makeCompany({ schedulingMode })],
    resources: RESOURCES,
    allocations: [allocation],
    timeOff,
    closures,
  })
  await resetStoreWithData(data, companyId)
  useStore.getState().setOriginDate('2026-06-01')
  const { startDate, endDate } = allocation
  const bar = makeBar({
    allocation,
    x: GEOM.getDateX(startDate),
    width: GEOM.getDatesWidth(startDate, endDate),
  })
  renderWithOwnerAndTooltip(
    <>
      {ROWS.map((id) => (
        <div key={id} data-resource-id={id} data-testid={`row-${id}`}>
          {id === allocation.resourceId && (
            <AllocationBar bar={bar} geom={GEOM} indexAtClientX={indexAtClientX} />
          )}
        </div>
      ))}
    </>
  )
  // jsdom has no layout, so each row is given the band the pointer is tested against.
  ROWS.forEach((id, index) => {
    const lane = new DOMRect(0, index * LANE_HEIGHT, 30 * DAY_WIDTH, LANE_HEIGHT)
    vi.spyOn(screen.getByTestId(`row-${id}`), 'getBoundingClientRect').mockReturnValue(lane)
  })
  return allocation
}

/** Reads the dates a bar covers back from its pixels. */
function readBarDates(): DateRange {
  const { left, width } = screen.getByTestId('allocation-bar').style
  const start = Number.parseFloat(left)
  const dateAt = (x: number) => addDaysISO('2026-06-01', indexAtClientX(x))
  return range(dateAt(start), dateAt(start + Number.parseFloat(width)))
}

/** Presses and drags, leaving the pointer held; the returned call releases it. */
function dragBar({ allocation, mode, deltaDays, row }: Gesture) {
  const own = ROWS.indexOf(allocation.resourceId ?? OWN_ROW)
  const pointerAt = (days: number, rowIndex: number) => ({
    button: 0,
    pointerId: 1,
    // Mid-month, so a drag in either direction stays inside the measured columns.
    clientX: (15 + days) * DAY_WIDTH + 10,
    clientY: rowIndex * LANE_HEIGHT + 10,
  })
  const handle = screen.getByTestId(mode === 'move' ? 'allocation-bar' : mode)
  fireEvent.pointerDown(handle, pointerAt(0, own))
  const end = pointerAt(deltaDays, row === undefined ? own : ROWS.indexOf(row))
  // The extra pixels cross the drag threshold even when no whole day is covered.
  const held = { ...end, clientX: end.clientX + 5 }
  fireEvent.pointerMove(document, held)
  return () => fireEvent.pointerUp(document, held)
}

function pressArrow({ mode, deltaDays }: Gesture) {
  if (Math.abs(deltaDays) !== 1) throw new Error('One key press moves one day.')
  fireEvent.keyDown(screen.getByTestId('allocation-bar'), {
    key: deltaDays === 1 ? 'ArrowRight' : 'ArrowLeft',
    altKey: mode === 'resize-start',
    shiftKey: mode === 'resize-end',
  })
}

const readNotice = () => useStore.getState().notice?.message

function expectNothingSaved() {
  expect(updateAllocation).not.toHaveBeenCalled()
  expect(reassignAllocation).not.toHaveBeenCalled()
}

const friday = range('2026-06-05', '2026-06-05')
const tuesday = range('2026-06-02', '2026-06-02')
const wednesday = range('2026-06-03', '2026-06-03')
const saturday = range('2026-06-06', '2026-06-06')
const sunday = range('2026-06-07', '2026-06-07')
const thursdayToFriday = range('2026-06-04', '2026-06-05')
const mondayToTuesday = range('2026-06-08', '2026-06-09')

interface LandingCase extends Gesture, Schedule {
  name: string
  lands: DateRange
  /** The keyboard cannot change the person, so a case on another row does not apply to it. */
  keyboard: 'applies' | 'not applicable'
}

const LANDING_CASES: LandingCase[] = [
  {
    name: 'a move across the weekend',
    allocation: thursdayToFriday,
    mode: 'move',
    deltaDays: 1,
    lands: range('2026-06-05', '2026-06-08'),
    keyboard: 'applies',
  },
  {
    name: 'a resize from the start',
    allocation: mondayToTuesday,
    mode: 'resize-start',
    deltaDays: -1,
    lands: range('2026-06-05', '2026-06-09'),
    keyboard: 'applies',
  },
  {
    name: 'a resize from the end',
    allocation: thursdayToFriday,
    mode: 'resize-end',
    deltaDays: 1,
    lands: range('2026-06-04', '2026-06-08'),
    keyboard: 'applies',
  },
  {
    name: 'a straight drop on a person with a different working week',
    allocation: thursdayToFriday,
    mode: 'move',
    deltaDays: 0,
    row: 'midweek',
    lands: range('2026-06-04', '2026-06-09'),
    keyboard: 'not applicable',
  },
  {
    name: 'a diagonal drop on a person with a different working week',
    allocation: thursdayToFriday,
    mode: 'move',
    deltaDays: 1,
    row: 'midweek',
    lands: range('2026-06-09', '2026-06-10'),
    keyboard: 'not applicable',
  },
  {
    name: 'a booking that ignores working days',
    allocation: { ...thursdayToFriday, ignoreWorkingDays: true },
    mode: 'move',
    deltaDays: 1,
    lands: range('2026-06-05', '2026-06-06'),
    keyboard: 'applies',
  },
  {
    name: "a booking that ignores working days on another person's day off",
    allocation: { ...friday, ignoreWorkingDays: true },
    mode: 'move',
    deltaDays: 1,
    row: 'midweek',
    lands: saturday,
    keyboard: 'not applicable',
  },
  {
    name: 'a move onto time off',
    allocation: tuesday,
    mode: 'move',
    deltaDays: 1,
    timeOff: [makeTimeOff({ companyId, resourceId: OWN_ROW, ...wednesday })],
    lands: wednesday,
    keyboard: 'applies',
  },
  {
    name: "a drop onto another person's time off",
    allocation: wednesday,
    mode: 'move',
    deltaDays: 0,
    row: 'midweek',
    timeOff: [makeTimeOff({ companyId, resourceId: 'midweek', ...wednesday })],
    lands: wednesday,
    keyboard: 'not applicable',
  },
  {
    name: 'a move onto a closure',
    allocation: tuesday,
    mode: 'move',
    deltaDays: 1,
    closures: [makeClosure({ companyId, ...wednesday })],
    lands: wednesday,
    keyboard: 'applies',
  },
  {
    name: 'a drop onto another person during a closure',
    allocation: wednesday,
    mode: 'move',
    deltaDays: 0,
    row: 'midweek',
    closures: [makeClosure({ companyId, ...wednesday })],
    lands: wednesday,
    keyboard: 'not applicable',
  },
  {
    name: 'an external moving through the company week',
    allocation: { ...thursdayToFriday, resourceId: 'external' },
    mode: 'move',
    deltaDays: 1,
    lands: range('2026-06-05', '2026-06-08'),
    keyboard: 'applies',
  },
  {
    name: 'a drop on an external',
    allocation: friday,
    mode: 'move',
    deltaDays: 1,
    row: 'external',
    lands: range('2026-06-08', '2026-06-08'),
    keyboard: 'not applicable',
  },
  {
    name: 'a weekend booking that stays on its own row',
    allocation: saturday,
    mode: 'move',
    deltaDays: 1,
    lands: sunday,
    keyboard: 'applies',
  },
  {
    name: 'a move on a row with no working days',
    allocation: { ...friday, resourceId: 'no-days' },
    mode: 'move',
    deltaDays: 1,
    lands: saturday,
    keyboard: 'applies',
  },
  {
    name: 'a drop on a person deleted during the drag',
    allocation: saturday,
    mode: 'move',
    deltaDays: 0,
    row: 'deleted',
    lands: saturday,
    keyboard: 'not applicable',
  },
]

describe('where a gesture lands', () => {
  it.each(LANDING_CASES)('previews $name', async (gesture) => {
    await renderBar(gesture.allocation, gesture)
    dragBar(gesture)
    expect(readBarDates()).toEqual(gesture.lands)
    for (const id of ROWS) {
      const isTarget = id === gesture.row
      expect(screen.getByTestId(`row-${id}`).hasAttribute('data-droptarget')).toBe(isTarget)
    }
  })

  it.each(LANDING_CASES)('drops $name', async (gesture) => {
    const { id } = await renderBar(gesture.allocation, gesture)
    dragBar(gesture)()
    if (gesture.row === undefined) {
      expect(updateAllocation).toHaveBeenCalledExactlyOnceWith(id, gesture.lands)
      expect(reassignAllocation).not.toHaveBeenCalled()
      return
    }
    expect(reassignAllocation).toHaveBeenCalledExactlyOnceWith(id, {
      ...gesture.lands,
      resourceId: gesture.row,
    })
    expect(updateAllocation).not.toHaveBeenCalled()
  })

  it.each(LANDING_CASES.filter(({ keyboard }) => keyboard === 'applies'))(
    'nudges $name',
    async (gesture) => {
      const { id } = await renderBar(gesture.allocation, gesture)
      pressArrow(gesture)
      expect(updateAllocation).toHaveBeenCalledExactlyOnceWith(id, gesture.lands)
    }
  )
})

const REFUSED_DROPS: (Gesture & { name: string; previews: DateRange })[] = [
  {
    name: 'a non-working day',
    allocation: friday,
    mode: 'move',
    deltaDays: 0,
    row: 'midweek',
    previews: friday,
  },
  {
    name: 'a person with no working days',
    allocation: friday,
    mode: 'move',
    deltaDays: 1,
    row: 'no-days',
    // The bar keeps following the pointer through its own person's week.
    previews: range('2026-06-08', '2026-06-08'),
  },
]

describe('a refused gesture', () => {
  it.each(REFUSED_DROPS)('refuses a drop onto $name', async (gesture) => {
    await renderBar(gesture.allocation)
    const release = dragBar(gesture)
    expect(readBarDates()).toEqual(gesture.previews)
    expect(document.querySelector('[data-droptarget]')).toBeNull()

    release()
    expect(readNotice()).toBe(m.scheduler_toast_non_working_drop())
    expectNothingSaved()
  })

  it('refuses a resize when the person has no working days', async () => {
    const gesture: Gesture = {
      allocation: { ...thursdayToFriday, resourceId: 'no-days' },
      mode: 'resize-end',
      deltaDays: 1,
    }
    await renderBar(gesture.allocation)
    const release = dragBar(gesture)
    expect(readBarDates()).toEqual(thursdayToFriday)
    release()
    expect(readNotice()).toBe(m.scheduler_toast_no_effective_days_gesture())

    useStore.getState().setNotice(null)
    pressArrow(gesture)
    expect(readNotice()).toBe(m.scheduler_toast_no_effective_days_gesture())
    expectNothingSaved()
  })

  it('saves nothing when another button is the last one released', async () => {
    await renderBar(thursdayToFriday)
    dragBar({ allocation: thursdayToFriday, mode: 'move', deltaDays: -1 })
    expect(readBarDates()).not.toEqual(thursdayToFriday)
    fireEvent.pointerUp(document, { pointerId: 1, button: 2 })
    expect(readBarDates()).toEqual(thursdayToFriday)
    expectNothingSaved()
  })

  it('keeps the stored dates when a drag covers no whole day on its own row', async () => {
    // A move would shorten this Friday-to-Sunday booking to its one working day.
    const stored = range('2026-06-05', '2026-06-07')
    await renderBar(stored)
    const release = dragBar({ allocation: stored, mode: 'move', deltaDays: 0 })
    expect(readBarDates()).toEqual(stored)
    release()
    expect(readNotice()).toBeUndefined()
    expectNothingSaved()
  })
})

describe('hours in days mode', () => {
  const twoDays = range('2026-06-01', '2026-06-02')

  it.each([
    { name: 'keeps the total hours', hoursPerDay: 6, saved: 12, warned: false },
    { name: 'stops at the daily cap', hoursPerDay: 16, saved: MAX_HOURS_PER_DAY, warned: true },
  ])('$name when a drop or a nudge shortens a booking', async ({ hoursPerDay, saved, warned }) => {
    const gesture: Gesture = {
      allocation: { ...twoDays, hoursPerDay },
      mode: 'resize-end',
      deltaDays: -1,
    }
    const { id } = await renderBar(gesture.allocation, { schedulingMode: 'days' })
    const expected = [id, { ...range('2026-06-01', '2026-06-01'), hoursPerDay: saved }]

    dragBar(gesture)()
    expect(updateAllocation).toHaveBeenLastCalledWith(...expected)
    await vi.waitFor(() => expect(readNotice()).toBeDefined())
    expect(useStore.getState().notice?.tone).toBe(warned ? 'warning' : 'info')

    useStore.getState().setNotice(null)
    pressArrow(gesture)
    expect(updateAllocation).toHaveBeenCalledTimes(2)
    expect(updateAllocation).toHaveBeenLastCalledWith(...expected)
    if (!warned) return
    await vi.waitFor(() =>
      expect(readNotice()).toBe(
        m.scheduler_toast_capped({ max: MAX_HOURS_PER_DAY, shortcut: buildUndoShortcut() })
      )
    )
  })

  it('always sends hours from the keyboard, but only changed hours from a drop', async () => {
    // A weekend booking has no measurable work, so a resize leaves its daily hours alone.
    const gesture: Gesture = { allocation: saturday, mode: 'resize-end', deltaDays: 1 }
    const { id } = await renderBar(saturday, { schedulingMode: 'days' })
    const lands = range('2026-06-06', '2026-06-08')

    dragBar(gesture)()
    expect(updateAllocation).toHaveBeenLastCalledWith(id, lands)
    pressArrow(gesture)
    expect(updateAllocation).toHaveBeenLastCalledWith(id, { ...lands, hoursPerDay: 8 })
  })

  it('leaves the hours of a reassignment to the server', async () => {
    const gesture: Gesture = {
      allocation: thursdayToFriday,
      mode: 'move',
      deltaDays: 0,
      row: 'external',
    }
    const { id } = await renderBar(gesture.allocation, { schedulingMode: 'days' })
    dragBar(gesture)()
    expect(reassignAllocation).toHaveBeenCalledExactlyOnceWith(id, {
      ...thursdayToFriday,
      resourceId: 'external',
    })
  })
})
