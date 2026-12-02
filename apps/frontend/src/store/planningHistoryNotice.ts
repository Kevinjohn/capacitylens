import { m } from '@/i18n'
import { getErrorDetails } from '@/data/planning/planningErrors'
import { isShownByPlanningState } from '@/data/planning/planningNotices'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from './useStore'

/** Runs one Undo or Redo and tells the person the outcome: a toast when it is done, a warning when
 * the server no longer holds the step (entries expire two hours after they are committed), and an
 * error for any other refusal the planning state does not already show. */
export function runHistoryStepWithNotice(kind: 'undo' | 'redo', step: () => Promise<boolean>) {
  const { setNotice } = useStore.getState()
  step().then(
    (done) => {
      if (done) setNotice(kind === 'undo' ? m.scheduler_undo_done() : m.scheduler_redo_done())
    },
    (error: unknown) => {
      if (getErrorDetails(error).code === 'E_EMPTY_HISTORY') {
        setNotice(
          kind === 'undo' ? m.scheduler_undo_expired() : m.scheduler_redo_expired(),
          'warning'
        )
      } else if (!isShownByPlanningState(error)) {
        setNotice(resolveErrorMessage(error), 'error')
      }
    }
  )
}
