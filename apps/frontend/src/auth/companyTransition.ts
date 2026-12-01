import type { ClientMasqueradeEndReason, MasqueradeStatus } from './masqueradeApi'
import { useStore } from '@/store/useStore'
import { masqueradeApi } from './masqueradeApi'
import { masqueradeModel } from './masqueradeModelInstance'

/** The authenticated company-switch boundary. It ends any current read projection before the
 * persistence subscriber installs another company's set. */
export async function transitionCompany(companyId: string | null): Promise<boolean> {
  return masqueradeModel.transitionCompany(companyId)
}

/** Start a server-backed read-only member projection through the transition owner. */
export async function startMasquerade(
  companyId: string,
  targetUserId: string,
  navigate?: (to: string) => void
): Promise<boolean> {
  return masqueradeModel.start(companyId, targetUserId, navigate)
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

/** Retry the active read projection through the transition owner. */
export async function retryMasqueradeProjection(): Promise<boolean> {
  return masqueradeModel.retryProjection()
}

/** End the active projection through the transition owner. */
export async function endMasquerade(
  reason: ClientMasqueradeEndReason = 'explicit',
  navigate?: (to: string) => void
): Promise<boolean> {
  return masqueradeModel.end(reason, navigate)
}
