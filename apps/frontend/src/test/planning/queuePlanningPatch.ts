import type { PlanningExecution, PlanningMutationSuccess } from '@/api/planningContracts'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'
import { makeReceipt } from './makeReceipt'
import type { PlanningPatch, StubPlanningTransport } from './stubPlanningTransport'

/** Queue a receipt and the rows it changes, without teaching the transport planning rules. */
export function queuePlanningPatch(
  changed: (execution: PlanningExecution) => PlanningPatch,
  receipt: Pick<PlanningMutationSuccess, 'advisory' | 'repeatAdvisory'> = {},
  transport: StubPlanningTransport = getStubPlanningTransport()
): void {
  transport.respondNext(
    (execution) => makeReceipt(execution.mutationId, (execution.baseRevision ?? 0) + 1, receipt),
    undefined,
    changed
  )
}
