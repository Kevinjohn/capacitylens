import type { MasqueradeStatus } from './masqueradeApi'
import { useStore } from '@/store/useStore'
import { masqueradeApi } from './masqueradeApi'
import { masqueradeModel } from './masqueradeModelInstance'

/** Adopt current server status unless the refresh that read it is no longer current. */
export async function adoptMasqueradeStatus(
  status: MasqueradeStatus,
  isCurrent: () => boolean = () => true
): Promise<boolean> {
  if (!isCurrent()) return false
  await masqueradeModel.adoptStatus(status)
  return true
}

/** Refresh the authoritative mode at its fixed deadline or after explicit reconciliation. */
export async function reconcileMasqueradeStatus(): Promise<void> {
  const isCurrent = masqueradeModel.captureStatusReconciliation()
  const status = await masqueradeApi.status(useStore.getState().activeCompanyId ?? undefined)
  await adoptMasqueradeStatus(status, isCurrent)
}
