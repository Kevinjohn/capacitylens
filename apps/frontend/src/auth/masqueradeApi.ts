import type { Route } from '@capacitylens/backend/registry'
import { requestApi } from '@/api/queryClient'
import type { ApiResult } from '@/api/queryClient'
import { isRole } from '@capacitylens/shared/account/types'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { isTimestamp } from '@/account/accessResult'
import { extractApiErrorMessage } from '@/lib/readApiError'
import { parseAccessGrant } from './accessGrant'

type MasqueradeStartState = Extract<
  Route.Response<'api.masquerade.store'>['data'],
  { active: true }
>
type StartMasqueradeBody = Route.Body<'api.masquerade.store'>
type EndMasqueradeBody = Route.Body<'api.masquerade.destroy'>

/** End reasons accepted from the browser-facing DELETE route. */
export type ClientMasqueradeEndReason = EndMasqueradeBody['reason']

/** The active view-as projection the browser keeps: the server's active status without its
 * request proof and the signed-in actor. */
export type MasqueradeState = Omit<
  Extract<Route.Response<'api.masquerade.show'>['data'], { active: true }>,
  'active' | 'masqueradeToken' | 'actor'
>

/** Identity-wide view-as status plus the proof for requests captured in that context. */
export type MasqueradeStatus =
  | { active: false; masqueradeToken: string | null }
  | ({ active: true; masqueradeToken: string } & MasqueradeState)

// The decoded body is checked as untrusted input; the typed answer is what the browser keeps.
function readCompanyId(value: unknown, companyIdFallback?: string): string | undefined {
  return isRecord(value) && typeof value.companyId === 'string'
    ? value.companyId
    : companyIdFallback
}

function isMasqueradeState<T>(
  value: T,
  companyIdFallback?: string
): value is Extract<T, { active: true }> {
  const state: unknown = value
  if (!isRecord(state)) return false
  const companyId = readCompanyId(state, companyIdFallback)
  return (
    typeof companyId === 'string' &&
    companyId.length > 0 &&
    typeof state.targetUserId === 'string' &&
    state.targetUserId.length > 0 &&
    typeof state.targetName === 'string' &&
    isRole(state.effectiveRole) &&
    isTimestamp(state.startedAt) &&
    isTimestamp(state.expiresAt) &&
    typeof state.token === 'string' &&
    state.token.length > 0 &&
    parseAccessGrant(state) !== null
  )
}

function parseBootstrapActor(
  value: unknown
): { id: string; name: string | null; email: string } | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.email !== 'string' ||
    !value.email
  ) {
    return null
  }
  if (value.name !== undefined && value.name !== null && typeof value.name !== 'string') {
    return null
  }
  return {
    id: value.id,
    ...(typeof value.name === 'string' || value.name === null ? { name: value.name } : {}),
    email: value.email,
  } as { id: string; name: string | null; email: string }
}

export type MasqueradeBootstrapStatus = Route.Response<'api.masquerade.show'>['data']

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
    const body: unknown = status
    if (
      typeof body === 'object' &&
      body !== null &&
      (body as { active?: unknown }).active === false
    ) {
      const masqueradeToken = (body as { masqueradeToken?: unknown }).masqueradeToken
      if (
        !Object.hasOwn(body, 'masqueradeToken') ||
        (masqueradeToken !== null &&
          (typeof masqueradeToken !== 'string' || masqueradeToken.length === 0))
      ) {
        throw new Error('The server returned an invalid masquerade status.')
      }
      return { active: false, masqueradeToken }
    }
    if (!isMasqueradeState(status, companyId) || (body as { active?: unknown }).active !== true) {
      throw new Error(
        extractApiErrorMessage(body) ?? 'The server returned an invalid masquerade status.'
      )
    }
    const masqueradeToken = (body as { masqueradeToken?: unknown }).masqueradeToken
    if (
      typeof masqueradeToken !== 'string' ||
      masqueradeToken.length === 0 ||
      masqueradeToken !== status.token
    ) {
      throw new Error('The server returned an invalid masquerade status.')
    }
    const actor = parseBootstrapActor((body as { actor?: unknown }).actor)
    if (!actor) {
      throw new Error('The server returned an invalid masquerade actor.')
    }
    return { ...status, companyId: readCompanyId(body, companyId) ?? status.companyId, actor }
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
