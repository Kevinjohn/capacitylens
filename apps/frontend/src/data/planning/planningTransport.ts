import { readApiFailure } from '@/api/productHttpError'
import type { PlanningExecution, PlanningMutationSuccess } from '@/api/planningContracts'
import { client } from '@/api/queryClient'
import { PlanningCacheError } from './planningErrors'
import type { PlanningSessionScope, PlanningTransport } from './planningCacheTypes'

type PlanningClient = typeof client

// The caller captures the proof into the context at dispatch. A missing one sends an empty proof,
// which is explicit too: a delayed action never inherits a newer shared context.
function masqueradeHeaders(context: PlanningSessionScope) {
  return { 'X-Masquerade-Context': context.masqueradeToken ?? '' }
}

// The generated controller union includes its void refusal branch. A missing success body
// cannot acknowledge an execution, even when the HTTP status was successful.
function requireReply<T>(reply: T | void): T {
  if (reply === undefined) throw new Error('The planning response contained no acknowledgement.')
  return reply
}

function mapPlanningError(error: unknown): unknown {
  const failure = readApiFailure(error)
  if (!failure) return error
  return new PlanningCacheError(
    failure.message ?? 'The planning request was refused.',
    failure.code,
    failure.status,
    false
  )
}

async function sendOperation(
  apiClient: PlanningClient,
  context: PlanningSessionScope,
  { mutationId, intent, expectedUpdatedAt }: PlanningExecution,
  signal: AbortSignal
): Promise<PlanningMutationSuccess> {
  return requireReply(
    await apiClient.request('api.planning_mutations.store', {
      params: { companyId: context.companyId },
      body: {
        mutationId,
        intent,
        ...(expectedUpdatedAt === undefined ? {} : { expectedUpdatedAt }),
      },
      headers: masqueradeHeaders(context),
      signal,
    })
  ).data
}

/** Calls implemented generated routes directly; this transport never owns or persists planning data.
 * The shared client is read per request: the store builds this transport while the client module
 * may still be loading, because the fetch boundary reaches the store for its audit notice. */
export function createPlanningTransport(apiClient?: PlanningClient): PlanningTransport {
  const api = () => apiClient ?? client
  return {
    async read(context, signal, { ifRevision } = {}) {
      try {
        const snapshot = requireReply(
          await api().request('api.planning.show', {
            params: { companyId: context.companyId },
            query: {
              ...(ifRevision === undefined ? {} : { ifRevision }),
            },
            headers: masqueradeHeaders(context),
            signal,
          })
        ).data
        if (snapshot.companyId !== context.companyId) {
          throw new PlanningCacheError("The server returned another company's planning data.")
        }
        const access = snapshot.access
        const base = {
          revision: snapshot.revision,
          access: {
            actorId: access.actorId,
            effectiveActorId: access.effectiveActorId,
            role: access.role,
            canWrite: access.canWrite,
            canSeePrivateNames: access.canSeePrivateNames,
            canSeeTimeOffNote: access.canSeeTimeOffNote,
          },
          today: snapshot.today,
          ...(snapshot.gettingStartedDismissed === null ||
          typeof snapshot.gettingStartedDismissed === 'boolean'
            ? { gettingStartedDismissed: snapshot.gettingStartedDismissed }
            : {}),
          ...(typeof snapshot.orientationDismissed === 'boolean'
            ? { orientationDismissed: snapshot.orientationDismissed }
            : {}),
        }
        return snapshot.content === 'unchanged'
          ? { ...base, content: 'unchanged' }
          : {
              ...base,
              content: 'full',
              data: snapshot.data,
              ...(snapshot.initialScheduleDate
                ? { initialScheduleDate: snapshot.initialScheduleDate }
                : {}),
              gettingStarted: snapshot.gettingStarted,
              exampleDataAvailable: snapshot.exampleDataAvailable,
            }
      } catch (error) {
        throw mapPlanningError(error)
      }
    },
    async execute(context, execution, signal) {
      try {
        return await sendOperation(api(), context, execution, signal)
      } catch (error) {
        throw mapPlanningError(error)
      }
    },
  }
}
