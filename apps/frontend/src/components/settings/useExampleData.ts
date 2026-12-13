import type { AppData } from '@capacitylens/shared/types/entities'
import { useState } from 'react'
import { useCan } from '@/auth/permissionContext'
import { companyDataRequests } from '@/data/companyDataRequests'
import { AUDIT_WARNING_HEADER } from '@/lib/auditWarning'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { m } from '@/i18n'
import { runSuspendedReplacement } from '@/store/suspendedReplacement'
import type { SuspendedReplacementOutcome } from '@/store/suspendedReplacement'
import { useScopedData } from '@/store/useScopedData'
import { useStore } from '@/store/useStore'

/** Ignore the infrastructure Internal client when deciding whether rows hold user content. */
function isEmptyOfUserContent(data: AppData): boolean {
  return (
    data.resources.length === 0 &&
    data.clients.every((client) => client.builtin === true) &&
    data.projects.length === 0 &&
    data.allocations.length === 0
  )
}

function reportExampleData(
  outcome: SuspendedReplacementOutcome<unknown>,
  setNotice: (message: string, tone: 'error' | 'warning' | 'info') => void
): void {
  switch (outcome.kind) {
    case 'blocked':
      setNotice(m.settings_example_data_blocked(), 'error')
      return
    case 'departed':
      return
    case 'refused':
      setNotice(
        outcome.message ?? m.settings_example_data_failed({ status: outcome.status }),
        'error'
      )
      return
    case 'uncertain': {
      const { failure } = outcome
      const message =
        failure.kind === 'status'
          ? (failure.message ?? m.settings_example_data_failed({ status: failure.status }))
          : resolveErrorMessage(failure.cause)
      setNotice(
        outcome.reloadRequired
          ? `${message} ${m.settings_example_data_unknown_reload_required()}`
          : message,
        'error'
      )
      return
    }
    case 'committed': {
      if (outcome.reloadRequired) {
        setNotice(m.settings_example_data_reload(), 'warning')
        return
      }
      const degradedAudit = outcome.headers.get(AUDIT_WARNING_HEADER) === 'true'
      setNotice(
        degradedAudit
          ? `${m.settings_example_data_added()} ${m.app_audit_log_warning()}`
          : m.settings_example_data_added(),
        degradedAudit ? 'warning' : 'info'
      )
      return
    }
  }
}

/** Shares the example-data eligibility and replacement action between Settings and Getting started. */
export function useExampleData() {
  const companyId = useStore((state) => state.activeCompanyId)
  const setNotice = useStore((state) => state.setNotice)
  const canManageMembers = useCan('members:manage')
  const hasNoActiveContent = isEmptyOfUserContent(useScopedData())
  const exampleDataAvailable = useStore((state) => state.planning.exampleDataAvailable)
  const [busy, setBusy] = useState(false)
  const [examplesMayBeApplied, setExamplesMayBeApplied] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const eligible =
    canManageMembers && hasNoActiveContent && exampleDataAvailable === true && companyId !== null

  const addExampleData = async () => {
    if (!eligible || busy) return
    setBusy(true)
    try {
      const outcome = await runSuspendedReplacement({
        send: () => companyDataRequests.addExampleData(companyId),
        recovery: 'refresh',
      })
      setExamplesMayBeApplied(outcome.kind === 'committed' || outcome.kind === 'uncertain')
      reportExampleData(outcome, setNotice)
    } finally {
      setBusy(false)
      setConfirmOpen(false)
    }
  }

  return {
    eligible,
    busy,
    suppressFirstBookingCompletion: busy || examplesMayBeApplied,
    confirmOpen,
    setConfirmOpen,
    requestAdd: () => {
      if (eligible && !busy) setConfirmOpen(true)
    },
    addExampleData,
  }
}
