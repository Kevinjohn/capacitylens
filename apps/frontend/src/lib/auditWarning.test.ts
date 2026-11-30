import { afterEach, describe, expect, it } from 'vitest'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { AUDIT_WARNING_HEADER, noteAuditWarning } from './auditWarning'

const nextMacrotask = () => new Promise((resolve) => setTimeout(resolve, 0))
const warned = (value: string) => ({ headers: new Headers({ [AUDIT_WARNING_HEADER]: value }) })

afterEach(() => {
  useStore.getState().setNotice(null)
})

describe('noteAuditWarning', () => {
  it('uses the stable, namespaced response header', () => {
    expect(AUDIT_WARNING_HEADER).toBe('x-capacitylens-audit-warning')
  })

  it('shows the warning notice after the action feedback of the same turn', async () => {
    noteAuditWarning(warned('true'))
    useStore.getState().setNotice('Member removed.')
    expect(useStore.getState().notice).toEqual({ message: 'Member removed.', tone: 'info' })

    await nextMacrotask()
    expect(useStore.getState().notice).toEqual({
      message: m.app_audit_log_warning(),
      tone: 'warning',
    })
  })

  it('stays silent without the warning header', async () => {
    noteAuditWarning(warned('false'))
    noteAuditWarning({ headers: new Headers() })
    noteAuditWarning({})

    await nextMacrotask()
    expect(useStore.getState().notice).toBeNull()
  })
})
