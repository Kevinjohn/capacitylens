import { m } from '@/i18n'

/**
 * The message for a new password the server screened out, or `null` when the code is not a
 * screening refusal.
 */
export function resolvePasswordScreeningMessage(code: string | undefined): string | null {
  if (code === 'E_ACCOUNT_KIT_COMMON_PASSWORD') return m.password_err_common()
  if (code === 'E_ACCOUNT_KIT_CONTEXT_PASSWORD') return m.password_err_context()
  return null
}
