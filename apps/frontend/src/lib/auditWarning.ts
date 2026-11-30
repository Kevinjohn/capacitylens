import { m } from '@/i18n'
import { useStore } from '@/store/useStore'

/** The response header an API server sets when supplementary server logging failed after the change committed. */
export const AUDIT_WARNING_HEADER = 'x-capacitylens-audit-warning'

/** Shows the audit warning when a response reports that supplementary server logging failed after
 * the change committed. The notice waits one macrotask so it follows, rather than yields to, the
 * action's own immediate feedback; actions awaiting further work must also retain this response
 * fact in their final notice.
 */
export function noteAuditWarning(res: {
  headers?: { get?: (name: string) => string | null }
}): void {
  if (res.headers === undefined || res.headers.get === undefined) return
  if (res.headers.get(AUDIT_WARNING_HEADER) !== 'true') return
  globalThis.setTimeout(() => {
    useStore.getState().setNotice(m.app_audit_log_warning(), 'warning')
  }, 0)
}
