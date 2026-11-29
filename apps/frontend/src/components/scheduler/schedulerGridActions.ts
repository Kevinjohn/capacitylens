import { createContext, useContext } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { ID, ISODate } from '@capacitylens/shared/types/entities'
import type { DialogState } from './schedulerGridDialog'

/** Grid-wide callbacks the row leaves call; the grid memoises the value so it stays stable. */
export interface SchedulerGridActions {
  setDialog: Dispatch<SetStateAction<DialogState | null>>
  onViewSchedule: (resourceId: ID, opener: HTMLButtonElement) => void
  /** Reads the date at the timeline's left edge when called, not at render. */
  visibleStartDate: () => ISODate
  /** Opens the edit dialog for an allocation. */
  editAllocation: (allocationId: ID) => void
  /** Opens the create or time-off dialog for a range drawn on a lane. */
  createFromDraw: (resourceId: ID, startDate: ISODate, endDate: ISODate) => void
}

/** Supplies {@link SchedulerGridActions} to the rows of one scheduler grid. */
export const SchedulerGridActionsContext = createContext<SchedulerGridActions | null>(null)

/** Reads the enclosing grid's actions; a row rendered outside a grid is a programming error. */
export function useSchedulerGridActions(): SchedulerGridActions {
  const actions = useContext(SchedulerGridActionsContext)
  if (!actions) throw new Error('Scheduler grid rows need a SchedulerGridActionsContext provider.')
  return actions
}

/** The scroll container of the enclosing scheduler grid; gestures find lanes and bars only inside it. */
export const SchedulerGridScrollContext = createContext<RefObject<HTMLElement | null> | null>(null)
