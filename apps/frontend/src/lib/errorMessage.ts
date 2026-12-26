import { m, readActiveDateLocale } from '@/i18n'
import { DomainError } from '@capacitylens/shared/domain/errors'
import type { DomainErrorCode } from '@capacitylens/shared/domain/errors'
import type { PackageErrorCode } from '@capacitylens/shared/api/httpErrors'
import { MAX_SPAN_DAYS } from '@capacitylens/shared/lib/schedulingDays'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { MASQUERADE_ERROR_CODES } from '@capacitylens/shared/domain/masquerade'
import { PlanningCacheError } from '@/data/planning/planningErrors'

// One entry per DomainErrorCode. The values are uncalled message references. This table is built
// once at import and Paraglide resolves the active locale at call time, so storing resolved strings
// here would freeze every message to the import-time language. The Record type makes omissions a
// type error.
const DOMAIN_ERROR_MESSAGES: Record<DomainErrorCode, () => string> = {
  E_RECORD_WRONG_COMPANY: m.domain_error_record_wrong_company,
  E_REFERENCE_WRONG_COMPANY: m.domain_error_reference_wrong_company,
  E_ACTIVITY_PROJECT_REQUIRED: m.domain_error_activity_project_required,
  E_ACTIVITY_PROJECT_FORBIDDEN: m.domain_error_activity_project_forbidden,
  E_ACTIVITY_PHASE_FORBIDDEN: m.domain_error_activity_phase_forbidden,
  E_ACTIVITY_PHASE_WRONG_COMPANY: m.domain_error_activity_phase_wrong_company,
  E_ACTIVITY_PHASE_PROJECT_REQUIRED: m.domain_error_activity_phase_project_required,
  E_ACTIVITY_PHASE_PROJECT_MISMATCH: m.domain_error_activity_phase_project_mismatch,
  E_RESOURCE_PROJECT_FORBIDDEN: m.domain_error_resource_project_forbidden,
  E_RESOURCE_KIND_IMMUTABLE: m.domain_error_resource_kind_immutable,
  E_RESOURCE_AVATAR_URL_INVALID: m.domain_error_resource_avatar_url_invalid,
  E_RESOURCE_AVATAR_URL_FORBIDDEN: m.domain_error_resource_avatar_url_forbidden,
  E_ALLOCATION_REFERENCES_INVALID: m.domain_error_allocation_references_invalid,
  E_ALLOCATION_PROJECT_FORBIDDEN: m.domain_error_allocation_project_forbidden,
  E_ALLOCATION_RESOURCE_INACTIVE: m.domain_error_allocation_resource_inactive,
  E_ALLOCATION_PROJECT_INACTIVE: m.domain_error_allocation_project_inactive,
  E_ALLOCATION_ACTIVITY_INACTIVE: m.domain_error_allocation_activity_inactive,
  E_PLACEHOLDER_PROJECT_MISSING: m.domain_error_placeholder_project_missing,
  E_PLACEHOLDER_PROJECT_MISMATCH: m.domain_error_placeholder_project_mismatch,
  E_EXTERNAL_ALLOCATION_HOURS: m.domain_error_external_allocation_hours,
  E_PLACEHOLDER_PROJECT_DEPENDENTS: m.domain_error_placeholder_project_dependents,
  E_ACTIVITY_PROJECT_DEPENDENTS: m.domain_error_activity_project_dependents,
  E_ALLOCATION_BEFORE_RESOURCE_AVAILABILITY: m.domain_error_allocation_before_resource_availability,
  E_ALLOCATION_AFTER_RESOURCE_AVAILABILITY: m.domain_error_allocation_after_resource_availability,
  E_DATE_REQUIRED: m.domain_error_date_required,
  E_DATE_INVALID: m.domain_error_date_invalid,
  E_DATE_REVERSED: m.domain_error_date_reversed,
  // This message interpolates the span cap, so it needs a wrapper rather than a bare reference.
  E_DATE_SPAN_TOO_LONG: () =>
    m.domain_error_date_span_too_long({
      max: MAX_SPAN_DAYS.toLocaleString(readActiveDateLocale()),
    }),
  E_TIME_OFF_RESOURCE_INVALID: m.domain_error_time_off_resource_invalid,
  E_TIME_OFF_RESOURCE_INACTIVE: m.domain_error_time_off_resource_inactive,
  E_TIME_OFF_EXTERNAL_RESOURCE: m.domain_error_time_off_external_resource,
  E_PROJECT_CLIENT_REQUIRED: m.domain_error_project_client_required,
}

/** Resolves a domain error code to its localised user-facing message. */
export const resolveDomainErrorMessage = (code: DomainErrorCode): string =>
  DOMAIN_ERROR_MESSAGES[code]()

// The sentence each package refusal has always shown. A package sends its own English sentence,
// so these keep the screens' words. A code left out keeps the server's sentence: the throttled
// confirmation names its wait, and the others already send the sentence shown here.
const PACKAGE_ERROR_MESSAGES: Partial<Record<PackageErrorCode, () => string>> = {
  E_ACCESS_CONTROL_FORBIDDEN: m.server_error_forbidden,
  E_ACCESS_CONTROL_SELF_MANAGEMENT: m.server_error_forbidden,
  E_ACCESS_CONTROL_OWNER_PROTECTED: m.server_error_forbidden,
  E_ACCESS_CONTROL_RANK_TOO_LOW: m.server_error_forbidden,
  E_ACCESS_CONTROL_NOT_A_MEMBER: m.server_error_not_a_member,
  E_ACCESS_CONTROL_USER_NOT_FOUND: m.server_error_not_found,
  E_ACCESS_CONTROL_SCOPE_NOT_FOUND: m.server_error_company_not_found,
  E_ACCESS_CONTROL_ALREADY_MEMBER: m.server_error_already_member,
  E_ACCESS_CONTROL_LAST_OWNER: m.server_error_last_owner,
  E_ACCESS_CONTROL_CONFLICT: m.server_error_company_changed,
  E_MASQUERADE_UNAUTHENTICATED: m.server_error_sign_in_required,
  E_MASQUERADE_NOT_ALLOWED: m.server_error_not_allowed,
  E_MASQUERADE_ACTION_BLOCKED: m.server_error_masquerade_read_only,
  E_MASQUERADE_ALREADY_ACTIVE: m.server_error_masquerade_active,
  E_MASQUERADE_CONTEXT_CHANGED: m.server_error_masquerade_context_changed,
  E_MASQUERADE_CONTEXT_REQUIRED: m.server_error_masquerade_context_required,
  E_MASQUERADE_INVALID_INPUT: m.server_error_masquerade_invalid,
  E_MASQUERADE_UNAVAILABLE: m.server_error_masquerade_unavailable,
  E_ADMISSION_REQUIRED: m.server_error_admission_required,
  E_ADMISSION_FORBIDDEN: m.server_error_access_denied,
  E_ADMISSION_CONFLICT: m.server_error_account_request_rejected,
  E_ADMISSION_INVALID_TRANSITION: m.server_error_account_request_rejected,
  E_ADMISSION_INVITATION_ALREADY_RECORDED: m.server_error_account_request_rejected,
  E_ADMISSION_BOOTSTRAP_APPROVAL_CHANGED: m.server_error_account_request_rejected,
  E_ADMISSION_POST_COMMIT: m.server_error_account_operation_failed,
  E_PASSWORD_CONFIRMATION_FORBIDDEN: m.server_error_confirm_again,
}

/** The sentence to show for a server error entry: the product's words for a package code, else the server's. */
export function resolveServerErrorMessage(code: string | undefined, message: string): string {
  const known =
    code !== undefined && Object.hasOwn(PACKAGE_ERROR_MESSAGES, code)
      ? PACKAGE_ERROR_MESSAGES[code as PackageErrorCode]
      : undefined
  return known ? known() : message
}

/**
 * The sentence for a refusal of the page's out-of-date View as member context, read from the
 * `ApiFailure` an error carries as its `cause`; null for any other error. Screens that replace a
 * refusal with their own copy show this sentence instead, so the person knows to refresh.
 */
export function resolveMasqueradeContextRefusal(error: unknown): string | null {
  const code = error instanceof Error && isRecord(error.cause) ? error.cause.code : undefined
  return code === MASQUERADE_ERROR_CODES.contextChanged ||
    code === MASQUERADE_ERROR_CODES.contextRequired
    ? resolveServerErrorMessage(code, '')
    : null
}

// The sentence for each new-password screening refusal, shown only where a new password is set.
const PASSWORD_SCREENING_MESSAGES = {
  E_ACCOUNT_KIT_COMMON_PASSWORD: m.password_err_common,
  E_ACCOUNT_KIT_CONTEXT_PASSWORD: m.password_err_context,
}

/**
 * The message for a new password the server screened out, or `null` when the code is not a
 * screening refusal.
 */
export function resolvePasswordScreeningMessage(code: string | undefined): string | null {
  if (code === undefined || !Object.hasOwn(PASSWORD_SCREENING_MESSAGES, code)) return null
  return PASSWORD_SCREENING_MESSAGES[code as keyof typeof PASSWORD_SCREENING_MESSAGES]()
}

/** Normalise anything thrown (an Error, a bare string, a React Router ErrorResponse, …)
 * to a human message, so a non-Error throw never renders a blank screen.
 *
 * @remarks This function returns the localized fallback for a value that carries no readable
 * message. Callers can use it as the catch sink without another guard. */
export function resolveErrorMessage(error: unknown): string {
  if (error instanceof DomainError) return resolveDomainErrorMessage(error.code)
  // The change may have saved; the form that is retried must say so, not show the transport text.
  if (error instanceof PlanningCacheError && error.uncertain) {
    return m.app_planning_unconfirmed()
  }
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  if (error && typeof error === 'object') {
    const statusText: unknown = (error as { statusText?: unknown }).statusText
    if (typeof statusText === 'string' && statusText.trim()) return statusText
  }
  return m.error_unexpected()
}
