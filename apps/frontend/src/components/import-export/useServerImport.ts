import { useEffect, useState } from 'react'
import { companyDataRequests, readImportSummary } from '@/data/companyDataRequests'
import type { ApplyImportInput, ImportSummary } from '@/data/companyDataRequests'
import { runSuspendedReplacement } from '@/store/suspendedReplacement'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from '@/store/useStore'
import type { SetNotice } from '@/store/types'
import { m } from '@/i18n'
import { buildSkippedMessage } from './importExportMessages'

type ImportReport = { setNotice: SetNotice; markReloadRequired: (message: string) => void }
// `errorRaised` means the fresh read set its own error notice, which the success must not replace.
type ImportRecovery = { reloadRequired: boolean; errorRaised: boolean }

const reportCommittedImport = (
  summary: ImportSummary,
  { reloadRequired, errorRaised }: ImportRecovery,
  { setNotice, markReloadRequired }: ImportReport
): void => {
  const { imported, skipped } = summary
  if (imported === null) {
    console.warn('import: 200 response with an off-spec body; the set was replaced server-side')
  } else if (summary.unchanged) {
    setNotice(m.data_import_done())
    return
  } else if (imported === 0) {
    const why = buildSkippedMessage(skipped, 'why')
    setNotice(m.data_no_records({ why }), 'error')
    return
  }
  if (reloadRequired) {
    markReloadRequired(m.data_import_refresh_failed())
    return
  }
  if (errorRaised) return
  const skippedNote = buildSkippedMessage(skipped, 'note')
  setNotice(
    imported === null
      ? m.data_import_done()
      : imported === 1
        ? m.data_imported_server_one({ count: imported, skipped: skippedNote })
        : m.data_imported_server_other({ count: imported, skipped: skippedNote })
  )
}

const runServerImport = async (input: ApplyImportInput, report: ImportReport): Promise<void> => {
  const { setNotice, markReloadRequired } = report
  const noticeBefore = useStore.getState().notice
  const outcome = await runSuspendedReplacement({
    send: () => companyDataRequests.applyImport(input),
    recovery: 'refresh',
    isChanged: (reply) => readImportSummary(reply).changed,
  })
  switch (outcome.kind) {
    case 'blocked':
      setNotice(m.data_import_blocked_unsynced(), 'error')
      return
    case 'departed':
      return
    case 'refused':
      setNotice(outcome.message ?? m.data_import_failed({ status: outcome.status }), 'error')
      return
    case 'uncertain':
      if (outcome.reloadRequired) markReloadRequired(m.data_import_unknown_reload_required())
      else setNotice(m.data_import_unknown_reloaded(), 'warning')
      return
    case 'committed': {
      const noticeAfter = useStore.getState().notice
      const errorRaised = noticeAfter !== noticeBefore && noticeAfter?.tone === 'error'
      const summary = readImportSummary(outcome.data)
      reportCommittedImport(
        summary,
        { reloadRequired: outcome.reloadRequired, errorRaised },
        report
      )
      return
    }
  }
}

/** Registers the import write guard and sends the password-confirmed replacement. */
export function useServerImport(busy: boolean) {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const setNotice = useStore((state) => state.setNotice)
  const setDirtyFormSource = useStore((state) => state.setDirtyFormSource)
  const [dirtySource] = useState(() => Symbol('import-busy'))

  useEffect(() => {
    if (!busy) return
    // Selecting another company clears the store’s dirty sources.
    setDirtyFormSource({ source: dirtySource, dirty: true })
    return () => setDirtyFormSource({ source: dirtySource, dirty: false })
  }, [activeCompanyId, busy, dirtySource, setDirtyFormSource])

  return async (input: ApplyImportInput): Promise<'settled' | 'reloadRequired'> => {
    let result: 'settled' | 'reloadRequired' = 'settled'
    try {
      await runServerImport(input, {
        setNotice,
        markReloadRequired: (message) => {
          result = 'reloadRequired'
          setNotice(message, 'error')
        },
      })
    } catch (error) {
      // Report a failed import-start boundary so recovery controls remain usable.
      if (useStore.getState().activeCompanyId !== input.companyId) return result

      setNotice(resolveErrorMessage(error) || m.data_import_failed({ status: 0 }), 'error')
    }
    return result
  }
}
