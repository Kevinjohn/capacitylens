import type { Route } from '@capacitylens/backend/registry'
import { requestApi } from '@/api/queryClient'
import type { ApiResult } from '@/api/queryClient'
import { extractApiErrorMessage } from '@/lib/readApiError'
import { isMasqueradeState, parseMasqueradeBootstrapStatus } from './masqueradeStatusParser'
import type { MasqueradeBootstrapStatus } from './masqueradeStatusParser'

export type { MasqueradeBootstrapStatus }

type MasqueradeStartState = Omit<
  Extract<Route.Response<'api.masquerade.store'>['data'], { active: true }>,
  'companyName'
> & {
  companyName?: string | null
}
type StartMasqueradeBody = Route.Body<'api.masquerade.store'>
type EndMasqueradeBody = Route.Body<'api.masquerade.destroy'>

/** End reasons accepted from the browser-facing DELETE route. */
export type ClientMasqueradeEndReason = EndMasqueradeBody['reason']

/** The active view-as projection the browser keeps: the server's active status without its
 * request proof and the signed-in actor. */
export type MasqueradeState = Omit<
  Extract<MasqueradeBootstrapStatus, { active: true }>,
  'active' | 'masqueradeToken' | 'actor'
>

/** Identity-wide view-as status plus the proof for requests captured in that context. */
export type MasqueradeStatus =
  | { active: false; masqueradeToken: string | null }
  | ({ active: true; masqueradeToken: string } & MasqueradeState)

function readMasqueradeData<Reply extends { data: unknown }>(
  result: ApiResult<Reply>,
  fallback: string
): Reply['data'] {
  if (!result.ok) {
    throw new Error(result.failure.message ?? `${fallback} (${result.failure.status}).`)
  }
  return result.data.data
}

/** Reads and changes the current user’s temporary masquerade. */
export const masqueradeApi = {
  async status(companyId?: string): Promise<MasqueradeBootstrapStatus> {
    const status = readMasqueradeData(
      await requestApi('api.masquerade.show', companyId ? { query: { companyId } } : {}),
      'View as member status could not be read'
    )
    return parseMasqueradeBootstrapStatus(status, companyId)
  },

  async start(companyId: string, targetUserId: string): Promise<MasqueradeStartState> {
    const body: StartMasqueradeBody = { targetUserId }
    const state = readMasqueradeData(
      await requestApi('api.masquerade.store', { params: { companyId }, body }),
      'View as member request failed'
    )
    if (!isMasqueradeState(state)) {
      throw new Error(
        extractApiErrorMessage(state) ?? 'The server returned an invalid masquerade state.'
      )
    }
    return state
  },

  async end(token: string, reason: ClientMasqueradeEndReason): Promise<void> {
    const body: EndMasqueradeBody = { token, reason }
    readMasqueradeData(
      await requestApi('api.masquerade.destroy', { body }),
      'View as member could not be ended'
    )
  },
}
