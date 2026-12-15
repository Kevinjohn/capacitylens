import type { ApplicationService } from '@adonisjs/core/types'
import { PlanningEventsService } from '#services/planning/planning_events_service'

/**
 * Binds one planning events hub for the process, so revision commits, the stream closers and the
 * events route share one subscriber table, and closes every open stream on graceful shutdown.
 */
export default class PlanningEventsProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(PlanningEventsService, () => new PlanningEventsService())
  }

  async shutdown() {
    const planningEvents = await this.app.container.make(PlanningEventsService)
    planningEvents.closeAll()
  }
}
