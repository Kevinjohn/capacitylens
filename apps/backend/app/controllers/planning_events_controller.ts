import { PassThrough } from 'node:stream'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PlanningAccessService } from '#services/planning/planning_access_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { planningEventsValidator } from '#validators/planning'

const KEEPALIVE_INTERVAL_MS = 20_000

function formatRevisionEvent(revision: number): string {
  return `event: revision\ndata: ${JSON.stringify({ revision })}\n\n`
}

/**
 * Lightweight Server-Sent Events stream for a company's planning revision. Emits only
 * `{ revision }` after transactions commit so open clients can refresh immediately instead of
 * waiting for the periodic revalidation interval.
 */
@inject()
export default class PlanningEventsController {
  #currentActor: CurrentActorService
  #access: PlanningAccessService
  #planningRevisions: PlanningRevisionService
  #planningEvents: PlanningEventsService

  constructor(
    currentActor: CurrentActorService,
    access: PlanningAccessService,
    planningRevisions: PlanningRevisionService,
    planningEvents: PlanningEventsService
  ) {
    this.#currentActor = currentActor
    this.#access = access
    this.#planningRevisions = planningRevisions
    this.#planningEvents = planningEvents
  }

  async show({ signIn, request, response }: HttpContext) {
    const { params } = await request.validateUsing(planningEventsValidator)
    const { companyId } = params
    // Verify membership and read the current revision inside a short transaction that releases
    // SQLite before the long-lived SSE stream opens.
    const initialRevision = await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      await this.#access.resolvePlanningAccess({ actor, trx }, companyId)
      return this.#planningRevisions.getPlanningRevision(trx, companyId)
    })

    const stream = new PassThrough()
    let closed = false
    let unsubscribe = () => {}

    const cleanup = () => {
      if (closed) return
      closed = true
      clearInterval(keepalive)
      unsubscribe()
      if (!stream.writableEnded) stream.end()
    }

    const keepalive = setInterval(() => {
      if (closed || stream.destroyed || stream.writableEnded) {
        cleanup()
        return
      }
      stream.write(': keepalive\n\n')
    }, KEEPALIVE_INTERVAL_MS)
    keepalive.unref()

    unsubscribe = this.#planningEvents.subscribe(companyId, {
      onRevision(revision) {
        if (closed || stream.destroyed || stream.writableEnded) {
          cleanup()
          return
        }
        stream.write(formatRevisionEvent(revision))
      },
      close: cleanup,
    })

    request.request.once('close', cleanup)
    stream.once('close', cleanup)

    response.header('Content-Type', 'text/event-stream; charset=utf-8')
    response.header('Cache-Control', 'no-store, no-cache, no-transform')
    response.header('Connection', 'keep-alive')
    response.header('X-Accel-Buffering', 'no')
    stream.write(formatRevisionEvent(initialRevision))
    return response.stream(stream)
  }
}
