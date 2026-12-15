// The server runs the Masquerade package's `masquerade:prune` at startup and hourly: it ends
// expired modes and deletes view-as events older than 365 days. A failed pass is logged and retried
// on the next one. The operator can also run `masquerade:prune`, `masquerade:status` and
// `masquerade:stop`.

import type { ApplicationService } from '@adonisjs/core/types'
import logger from '@adonisjs/core/services/logger'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { StorageMaintenanceService } from '#services/storage_maintenance_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'

const PRUNE_INTERVAL_MS = 60 * 60_000

/**
 * Expired sign-ins fail at once; pruning removes them at start and hourly, and with them the
 * session-bound proofs and restoration rows that cascade from each one. The same pass removes
 * completed request receipts, planning-mutation markers older than 30 days, audit entries older
 * than 365 days and expired view-as modes and events.
 */
export default class MaintenanceProvider {
  #pruneTimer?: NodeJS.Timeout

  constructor(protected app: ApplicationService) {}

  async ready() {
    if (this.app.inTest) return
    const storageMaintenance = await this.app.container.make(StorageMaintenanceService)
    // Shutdown can begin while an earlier provider is still getting ready; a pass started after
    // that would reopen the database once it has been closed.
    if (this.app.isTerminating || this.app.isTerminated) return
    // Each task reports its own failure, so one failing does not skip the others.
    const maintenance = storageMaintenance.createMaintenance(
      [
        ['Account sign-in pruning', () => accountKit.maintenance.prune()],
        ['Request receipt pruning', () => storageMaintenance.pruneRequestReceipts()],
        ['Planning mutation pruning', () => storageMaintenance.prunePlanningMutations()],
        ['Audit entry pruning', () => storageMaintenance.pruneAuditEntries()],
        ['Masquerade pruning', () => storageMaintenance.pruneExpiredMasquerades()],
      ],
      (task, error) => logger.error({ task, err: error }, `${task} failed`)
    )
    // A pass still in flight would reopen the database after shutdown closed it.
    this.app.terminating(() => maintenance.stop())
    void maintenance.run()
    this.#pruneTimer = setInterval(() => void maintenance.run(), PRUNE_INTERVAL_MS)
    this.#pruneTimer.unref()
  }

  async shutdown() {
    if (this.#pruneTimer) clearInterval(this.#pruneTimer)
    const planningEvents = await this.app.container.make(PlanningEventsService)
    planningEvents.closeAll()
  }
}
