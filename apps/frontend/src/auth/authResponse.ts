import { isRecord } from '@capacitylens/shared/lib/isRecord'
import type { ApiResult } from '@/api/queryClient'
import { useStore } from '@/store/useStore'
import { m, readDocumentDefaultLanguage, resolveSupportedLanguage } from '@/i18n'
import type { AccessGate, AdmissionSummary, AuthStatusResult } from './authStatus'
import { parseAuthUser } from './validateAuthUser'

interface AuthResponseFields {
  admission: unknown
  allowOpenSignUp: unknown
  defaultLanguage: unknown
  emailVerified: unknown
  membershipRequired: unknown
  companySetupRequired: unknown
  needsSetup: unknown
  passwordResetEmail: unknown
  user: unknown
}

function readField(value: object, key: keyof AuthResponseFields): unknown {
  return Reflect.get(value, key)
}

function parseAuthResponseFields(value: unknown): AuthResponseFields | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  return {
    admission: readField(value, 'admission'),
    allowOpenSignUp: readField(value, 'allowOpenSignUp'),
    defaultLanguage: readField(value, 'defaultLanguage'),
    emailVerified: readField(value, 'emailVerified'),
    membershipRequired: readField(value, 'membershipRequired'),
    companySetupRequired: readField(value, 'companySetupRequired'),
    needsSetup: readField(value, 'needsSetup'),
    passwordResetEmail: readField(value, 'passwordResetEmail'),
    user: readField(value, 'user'),
  }
}

function parseSignInResult(body: unknown): AuthStatusResult {
  // The sign-in refusal carries its setup and reset fields on its error entry.
  const entry: unknown = isRecord(body) && Array.isArray(body.errors) ? body.errors[0] : undefined
  const fields = parseAuthResponseFields(entry)
  return {
    kind: 'signIn',
    degraded: fields === null,
    hadUnsavedChanges: useStore.getState().planning.phase.kind === 'writing',
    needsSetup: fields?.needsSetup === true,
    passwordResetEmail: fields?.passwordResetEmail === true,
    allowOpenSignUp: fields?.allowOpenSignUp === true,
    defaultLanguage: resolveSupportedLanguage(
      typeof fields?.defaultLanguage === 'string'
        ? fields.defaultLanguage
        : readDocumentDefaultLanguage()
    ),
  }
}

const APPROVAL_STATUSES = new Set(['pending', 'approved', 'rejected', 'revoked'])

/** Reads the Account Kit decision the limited screen explains; null when the field is malformed. */
function parseAdmission(value: unknown): { admitted: boolean; summary: AdmissionSummary } | null {
  if (!isRecord(value) || typeof value.admitted !== 'boolean' || !isRecord(value.requirements)) {
    return null
  }
  const { requirements } = value
  const approval = isRecord(requirements.approval) ? requirements.approval : {}
  const status =
    typeof approval.status === 'string' && APPROVAL_STATUSES.has(approval.status)
      ? approval.status
      : 'pending'
  const invitation = isRecord(requirements.invitation) ? requirements.invitation : null
  const domain = isRecord(requirements.domain) ? requirements.domain : null
  return {
    admitted: value.admitted,
    summary: {
      approvalStatus: status as AdmissionSummary['approvalStatus'],
      requested: approval.requested === true,
      invitationMissing: invitation?.met === false,
      domainRefused: domain?.met === false && domain.reason === 'not_allowed',
    },
  }
}

/** The first limited screen that applies, in the order the server enforces them. */
function resolveAccessGate(fields: AuthResponseFields, admitted: boolean): AccessGate | undefined {
  if (fields.emailVerified === false) return 'verify-email'
  if (!admitted) return 'admission'
  if (fields.membershipRequired === true) return 'membership'
  return undefined
}

/** Reject identity responses that cannot be trusted. */
export function rejectInvalidResponse(): AuthStatusResult {
  console.warn(
    'AuthProvider: the session response had an unexpected body; nothing trustworthy learned'
  )
  return { kind: 'error', message: m.auth_service_invalid_response() }
}

/** Parse an authenticated identity payload from /api/v1/auth/me or /api/v1/bootstrap. */
export function parsePassResult(body: unknown): AuthStatusResult {
  const fields = parseAuthResponseFields(body)
  if (!fields) {
    return rejectInvalidResponse()
  }
  const user = parseAuthUser(fields.user)
  if (!user) {
    console.warn('AuthProvider: the session response arrived without a valid user')
    return { kind: 'error', message: m.auth_service_invalid_response() }
  }
  const admission = parseAdmission(fields.admission)
  // A missing gate field must not open the shell; the server still refuses data either way.
  if (
    !admission ||
    typeof fields.emailVerified !== 'boolean' ||
    typeof fields.membershipRequired !== 'boolean'
  ) {
    return rejectInvalidResponse()
  }
  const accessGate = resolveAccessGate(fields, admission.admitted)
  const next: Extract<AuthStatusResult, { kind: 'pass' }> = {
    kind: 'pass',
    user,
    companySetupRequired: fields.companySetupRequired === true,
    ...(accessGate ? { accessGate } : {}),
    admission: admission.summary,
    defaultLanguage: resolveSupportedLanguage(
      typeof fields.defaultLanguage === 'string' ? fields.defaultLanguage : undefined
    ),
  }
  return next
}

/** Parse the identity answer. */
export function readAuthResponse(result: ApiResult<{ data: unknown }>): AuthStatusResult {
  if (result.ok) return parsePassResult(result.data.data)
  const { status, message, body } = result.failure
  // A 401 always offers sign-in. An unreadable body degrades to the password form.
  if (status === 401) return parseSignInResult(body)
  if (status === 503) {
    return { kind: 'error', message: message ?? m.auth_check_failed({ status }) }
  }
  return { kind: 'error', message: m.auth_check_failed({ status }) }
}
