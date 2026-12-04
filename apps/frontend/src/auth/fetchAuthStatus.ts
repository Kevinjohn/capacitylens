import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { requestApi } from '@/api/queryClient'
import { isTransportFailure } from '@/api/fetchApi'
import { m } from '@/i18n'
import type { AuthStatusResult } from './authStatus'
import { parseAuthUser } from './validateAuthUser'
import { adoptMasqueradeStatus, captureMasqueradeStatusCheck } from './companyTransition'
import { masqueradeApi } from './masqueradeApi'
import { parseMasqueradeBootstrapStatus } from './masqueradeStatusParser'
import { rejectInvalidResponse, readAuthResponse, parsePassResult } from './authResponse'
import { publishBootstrapCompanySummaries } from './useCompanySummaries'
import { useStore } from '@/store/useStore'

async function resolveIdentityWhileMasqueradeStatusIsUnknown(
  statusError: unknown
): Promise<AuthStatusResult> {
  if (!isTransportFailure(statusError)) return buildAuthServiceError(statusError)
  try {
    const result = await requestApi('api.session.show', {})
    if (!result.ok) return readAuthResponse(result)
    // /me does not prove that masquerade is inactive. Keep the auth boundary closed even if
    // the endpoint succeeds while the status endpoint is unreachable.
    return buildAuthServiceError(statusError)
  } catch (error) {
    console.warn(
      'AuthProvider: /api/v1/auth/me also failed while masquerade status was unknown',
      error
    )
    return buildAuthServiceError(error)
  }
}

/** Ask the server who we are. This function is total and never throws. */
async function readActiveMasqueradeAuthStatus(
  masquerade: Extract<Awaited<ReturnType<typeof masqueradeApi.status>>, { active: true }>,
  isCurrent: () => boolean
): Promise<AuthStatusResult | null> {
  try {
    const user = parseAuthUser(masquerade.actor)
    if (!user) {
      return rejectInvalidResponse()
    }
    if (!(await adoptMasqueradeStatus(masquerade, isCurrent))) return null
    const next: Extract<AuthStatusResult, { kind: 'pass' }> = {
      kind: 'pass',
      user,
    }
    return next
  } catch (error) {
    console.warn('AuthProvider: active masquerade could not be adopted', error)
    return {
      kind: 'error',
      message: isTransportFailure(error)
        ? m.auth_service_unreachable()
        : m.auth_service_invalid_response(),
    }
  }
}

function buildAuthServiceError(error: unknown): AuthStatusResult {
  return {
    kind: 'error',
    message: isTransportFailure(error)
      ? m.auth_service_unreachable()
      : m.auth_service_invalid_response(),
  }
}

export async function fetchAuthStatus(isCurrent: () => boolean): Promise<AuthStatusResult | null> {
  let projectionIsCurrent: () => boolean
  let masquerade: Awaited<ReturnType<typeof masqueradeApi.status>>
  try {
    projectionIsCurrent = await captureMasqueradeStatusCheck()
    masquerade = await masqueradeApi.status(useStore.getState().activeCompanyId ?? undefined)
  } catch (error) {
    // /me can resolve only a 401 here; a successful response does not prove inactivity.
    console.warn('AuthProvider: masquerade status could not be checked', error)
    return resolveIdentityWhileMasqueradeStatusIsUnknown(error)
  }
  const acceptStatus = () => isCurrent() && projectionIsCurrent()
  if (!acceptStatus()) return null
  if (masquerade.active) {
    const activeStatus = await readActiveMasqueradeAuthStatus(masquerade, acceptStatus)
    return isCurrent() ? activeStatus : null
  }
  if (!(await adoptMasqueradeStatus(masquerade, acceptStatus))) return null
  if (!isCurrent()) return null
  try {
    return readAuthResponse(await requestApi('api.session.show', {}))
  } catch (error) {
    console.warn('AuthProvider: /api/v1/auth/me check failed', error)
    return buildAuthServiceError(error)
  }
}

/**
 * Reads initial masquerade status, session gates and enterable company summaries in one request
 * so cold page loads avoid serialising three separate reads before planning data can start.
 */
export async function fetchBootstrapAuthStatus(
  isCurrent: () => boolean,
  options?: { seedCompanyDirectory?: boolean }
): Promise<AuthStatusResult | null> {
  let projectionIsCurrent: () => boolean
  let reply: Awaited<ReturnType<typeof requestApi<'api.bootstrap.show'>>>
  // The open company, so an active view-as mode is reported where this page holds it.
  const companyId = useStore.getState().activeCompanyId ?? undefined
  const seedCompanyDirectory = options?.seedCompanyDirectory !== false
  const query = {
    ...(companyId ? { companyId } : {}),
    ...(seedCompanyDirectory ? {} : { includeCompanies: '0' as const }),
  }
  try {
    projectionIsCurrent = await captureMasqueradeStatusCheck()
    reply = await requestApi('api.bootstrap.show', Object.keys(query).length > 0 ? { query } : {})
  } catch (error) {
    console.warn('AuthProvider: /api/v1/bootstrap check failed', error)
    return buildAuthServiceError(error)
  }
  const acceptStatus = () => isCurrent() && projectionIsCurrent()
  if (!acceptStatus()) return null
  if (!reply.ok) return readAuthResponse(reply)
  const body: unknown = reply.data.data
  if (!isRecord(body)) return rejectInvalidResponse()

  let masquerade: Awaited<ReturnType<typeof masqueradeApi.status>>
  try {
    masquerade = parseMasqueradeBootstrapStatus(body.masquerade, companyId)
  } catch (error) {
    console.warn('AuthProvider: /api/v1/bootstrap returned invalid masquerade status', error)
    return buildAuthServiceError(error)
  }
  if (!acceptStatus()) return null
  if (masquerade.active) {
    const activeStatus = await readActiveMasqueradeAuthStatus(masquerade, acceptStatus)
    return isCurrent() ? activeStatus : null
  }
  if (!(await adoptMasqueradeStatus(masquerade, acceptStatus))) return null
  if (!isCurrent()) return null

  const session: unknown = body.session
  if (!isRecord(session) || typeof session.authenticated !== 'boolean') {
    return rejectInvalidResponse()
  }
  if (!session.authenticated) {
    return {
      kind: 'signIn',
      degraded: false,
      hadUnsavedChanges: useStore.getState().planning.phase.kind === 'writing',
      needsSetup: session.needsSetup === true,
      passwordResetEmail: session.passwordResetEmail === true,
      allowOpenSignUp: session.allowOpenSignUp === true,
    }
  }
  const result = parsePassResult(session)
  if (
    options?.seedCompanyDirectory !== false &&
    result.kind === 'pass' &&
    !result.accessGate &&
    !result.companySetupRequired &&
    body.companies !== null &&
    body.companies !== undefined
  ) {
    publishBootstrapCompanySummaries(body.companies, result.user.id, acceptStatus)
  }
  return result
}
