import { m } from '@/i18n'
import { resolvePasswordScreeningMessage } from './passwordScreening'

/** Maps recognized reset failure codes to fixed user-facing recovery messages. Unknown shapes use the generic fallback; raw server text may contain route internals and must not be rendered. */
export function resolveResetPasswordFailureMessage(
  body: { code?: string } | null,
  status?: number
): string {
  if (status === 404) return m.reset_err_unavailable()
  if (body === null) return m.reset_err_generic()
  if (body.code === 'E_INVALID_TOKEN') return m.reset_err_invalid()
  const screened = resolvePasswordScreeningMessage(body.code)
  if (screened) return screened
  return m.reset_err_generic()
}
