import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import type { MemberOperationDependencies } from './MemberOperationDependencies'
import type { useTeamDirectory } from './useTeamDirectory'

type MemberAccessDependencies = Pick<
  MemberOperationDependencies,
  'requestCompanyId' | 'isActiveCompany' | 'fail' | 'setNotice'
> & {
  reconcileDirectory: ReturnType<typeof useTeamDirectory>['reconcileDirectory']
}

async function reloadAuthorizedDirectory({
  companyId,
  message,
  isActiveCompany,
  setNotice,
  reconcileDirectory,
}: Pick<MemberAccessDependencies, 'isActiveCompany' | 'setNotice' | 'reconcileDirectory'> & {
  companyId: string
  message: string
}): Promise<{ kind: 'ready' } | { kind: 'stale' } | { kind: 'failed'; error: unknown }> {
  try {
    const read = await reconcileDirectory()
    if (!isActiveCompany(companyId)) return { kind: 'stale' }
    if (!read) {
      return { kind: 'failed', error: new Error(m.settings_members_err_authoritative_reload()) }
    }
    setNotice(m.settings_members_reconcile_directory({ message }), 'warning')
    return { kind: 'ready' }
  } catch (error) {
    // Return a typed failed reconciliation result so its owner can decide the visible recovery policy.
    return { kind: 'failed', error }
  }
}

/** Reconciles the member directory after a member change whose outcome is unknown. */
export function createMemberAccessReconciliation({
  requestCompanyId,
  isActiveCompany,
  fail,
  setNotice,
  reconcileDirectory,
}: MemberAccessDependencies) {
  const reconcileUnknownMutation = async (
    message: string,
    errorField: string | null = null
  ): Promise<void> => {
    const companyId = requestCompanyId()
    if (!isActiveCompany(companyId)) return
    const reloadResult = await reloadAuthorizedDirectory({
      companyId,
      message,
      isActiveCompany,
      setNotice,
      reconcileDirectory,
    })
    if (reloadResult.kind !== 'failed' || !isActiveCompany(companyId)) return
    fail(
      errorField,
      m.settings_members_reconcile_reload_failed({
        message,
        error: resolveErrorMessage(reloadResult.error),
      })
    )
  }
  return { reconcileUnknownMutation }
}
