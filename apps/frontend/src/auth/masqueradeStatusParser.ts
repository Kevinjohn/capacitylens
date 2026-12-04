import type { Route } from '@capacitylens/backend/registry'
import { isRole } from '@capacitylens/shared/account/types'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { isTimestamp } from '@/account/accessResult'
import { extractApiErrorMessage } from '@/lib/readApiError'
import { parseAccessGrant } from './accessGrant'

type MasqueradeActiveBootstrapStatus = Omit<
  Extract<Route.Response<'api.masquerade.show'>['data'], { active: true }>,
  'companyName'
> & {
  companyName?: string | null
}

/** Masquerade status returned by `/api/v1/masquerade` or `/api/v1/bootstrap`. */
export type MasqueradeBootstrapStatus =
  | Extract<Route.Response<'api.masquerade.show'>['data'], { active: false }>
  | MasqueradeActiveBootstrapStatus

function readCompanyId(value: unknown, companyIdFallback?: string): string | undefined {
  return isRecord(value) && typeof value.companyId === 'string'
    ? value.companyId
    : companyIdFallback
}

/** Validates an active masquerade state payload. */
export function isMasqueradeState<T>(
  value: T,
  companyIdFallback?: string
): value is Extract<T, { active: true }> {
  const state: unknown = value
  if (!isRecord(state)) return false
  const companyId = readCompanyId(state, companyIdFallback)
  const hasValidCompanyName =
    state.companyName === undefined ||
    state.companyName === null ||
    typeof state.companyName === 'string'
  return (
    typeof companyId === 'string' &&
    companyId.length > 0 &&
    hasValidCompanyName &&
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

/** Validates an untrusted masquerade bootstrap payload from /api/v1/masquerade or /api/v1/bootstrap. */
export function parseMasqueradeBootstrapStatus(
  body: unknown,
  companyId?: string
): MasqueradeBootstrapStatus {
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
  if (!isMasqueradeState(body, companyId) || (body as { active?: unknown }).active !== true) {
    throw new Error(
      extractApiErrorMessage(body) ?? 'The server returned an invalid masquerade status.'
    )
  }
  const status = body as Extract<MasqueradeBootstrapStatus, { active: true }>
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
}
