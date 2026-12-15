import { isShownByPlanningState } from '@/data/planning/planningNotices'
import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from '@/store/useStore'

/** Runs a client-side schedule undo or redo step and reports the outcome as a notice. */
export function runScheduleHistoryStep(
  direction: 'undo' | 'redo',
  step: () => Promise<boolean>
): void {
  void step().then(
    (applied) => {
      if (!applied) return
      useStore
        .getState()
        .setNotice(direction === 'undo' ? m.scheduler_undo_done() : m.scheduler_redo_done())
    },
    (error: unknown) => {
      if (isShownByPlanningState(error)) return
      useStore.getState().setNotice(resolveErrorMessage(error), 'error')
    }
  )
}
