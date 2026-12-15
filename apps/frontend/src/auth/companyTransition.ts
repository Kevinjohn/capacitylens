import type { ClientMasqueradeEndReason, MasqueradeStatus } from './masqueradeApi'
import { useStore } from '@/store/useStore'
import { masqueradeApi } from './masqueradeApi'
import { masqueradeModel } from './masqueradeModelInstance'

/** The authenticated company-switch boundary. */
export async function transitionCompany(companyId: string | null): Promise<boolean> {
  return masqueradeModel.transitionCompany(companyId)
}

/** Start a server-backed read-only member view and reload cleanly into it. */
export async function startMasquerade(companyId: string, targetUserId: string): Promise<boolean> {
  return masqueradeModel.start(companyId, targetUserId)
}

/** Adopt current server status unless the refresh that read it is no longer current. */
export async function adoptMasqueradeStatus(
  status: MasqueradeStatus,
  isCurrent: () => boolean = () => true
): Promise<boolean> {
  if (!isCurrent()) return false
  await masqueradeModel.adoptStatus(status)
  return true
}

/** Capture the current model projection before a status request can race a local transition. */
export async function captureMasqueradeStatusCheck(): Promise<() => boolean> {
  return masqueradeModel.captureStatusReconciliation()
}

/** Refresh the authoritative mode at its fixed deadline or after explicit reconciliation. */
export async function reconcileMasqueradeStatus(): Promise<void> {
  const isCurrent = await captureMasqueradeStatusCheck()
  const status = await masqueradeApi.status(useStore.getState().activeCompanyId ?? undefined)
  await adoptMasqueradeStatus(status, isCurrent)
}

/** End the active View as member session and reload back into the real user's view. */
export async function endMasquerade(
  reason: ClientMasqueradeEndReason = 'explicit'
): Promise<boolean> {
  return masqueradeModel.end(reason)
}
