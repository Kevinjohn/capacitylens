import { PassThrough } from 'node:stream'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PlanningAccessService } from '#services/planning/planning_access_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { planningEventsValidator } from '#validators/planning'

const KEEPALIVE_INTERVAL_MS = 20_000
const MAX_STREAM_LIFETIME_MS = 20 * 60 * 1000
const MAX_STREAM_BUFFER_BYTES = 64 * 1024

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

    const stream = new PassThrough()
    let closed = false
    let ready = false
    let latestEmitted = -1
    const bufferedRevisions: number[] = []
    let unsubscribe = () => {}
    let keepalive: ReturnType<typeof setInterval> | undefined
    let lifetime: ReturnType<typeof setTimeout> | undefined

    const cleanup = () => {
      if (closed) return
      closed = true
      if (keepalive) clearInterval(keepalive)
      if (lifetime) clearTimeout(lifetime)
      unsubscribe()
      if (!stream.writableEnded) stream.end()
    }

    const writeChunk = (chunk: string): boolean => {
      if (closed || stream.destroyed || stream.writableEnded) {
        cleanup()
        return false
      }
      if (stream.writableLength > MAX_STREAM_BUFFER_BYTES) {
        cleanup()
        return false
      }
      try {
        stream.write(chunk)
        return true
      } catch {
        cleanup()
        return false
      }
    }

    const emitRevision = (revision: number) => {
      if (!ready) {
        bufferedRevisions.push(revision)
        return
      }
      if (revision <= latestEmitted) return
      if (writeChunk(formatRevisionEvent(revision))) {
        latestEmitted = revision
      }
    }

    let initialRevision: number
    try {
      // Verify membership, register the subscriber BEFORE reading the initial revision (so no
      // concurrent commit slips between read and subscribe), and release SQLite immediately.
      initialRevision = await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
        await this.#access.resolvePlanningAccess({ actor, trx }, companyId)
        const registered = this.#planningEvents.subscribe(companyId, {
          userId: actor.userId,
          sessionId: actor.sessionId,
          onRevision: emitRevision,
          close: cleanup,
        })
        if (!registered) return -1
        unsubscribe = registered
        return this.#planningRevisions.getPlanningRevision(trx, companyId)
      })
    } catch (error) {
      cleanup()
      throw error
    }

    if (initialRevision < 0) {
      cleanup()
      return response.serviceUnavailable({
        errors: [
          {
            code: 'E_SERVICE_UNAVAILABLE',
            message: 'Too many active planning event streams. Try again shortly.',
          },
        ],
      })
    }

    if (response.response.destroyed || response.response.writableEnded) {
      cleanup()
      return
    }

    keepalive = setInterval(() => {
      writeChunk(': keepalive\n\n')
    }, KEEPALIVE_INTERVAL_MS)
    keepalive.unref()

    // Bound stream lifetime so EventSource reconnects and re-verifies session & membership.
    lifetime = setTimeout(cleanup, MAX_STREAM_LIFETIME_MS)
    lifetime.unref()

    response.response.once('close', cleanup)
    stream.once('close', cleanup)

    response.header('Content-Type', 'text/event-stream; charset=utf-8')
    response.header('Cache-Control', 'no-store, no-cache, no-transform')
    response.header('X-Accel-Buffering', 'no')

    ready = true
    emitRevision(initialRevision)
    for (const revision of bufferedRevisions) {
      emitRevision(revision)
    }
    bufferedRevisions.length = 0
    return response.stream(stream)
  }
}
