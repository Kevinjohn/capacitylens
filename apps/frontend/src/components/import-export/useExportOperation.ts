import { useRef, useState } from 'react'
import { useStore } from '@/store/useStore'
import { requestApi } from '@/api/queryClient'
import { API_BULK_TIMEOUT_MS } from '@/api/fetchApi'
import { downloadTextFile } from '@/lib/download'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { m } from '@/i18n'

/** Saves the export document the server builds for the active company, reporting a refusal as an error. */
export function useExportOperation() {
  const setNotice = useStore((state) => state.setNotice)
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  const exportData = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      if (!activeCompanyId) throw new Error('An active company is required before exporting.')
      // The document is saved exactly as the server wrote it.
      const result = await requestApi(
        'api.company_export.show',
        { params: { companyId: activeCompanyId }, responseType: 'text' },
        API_BULK_TIMEOUT_MS
      )
      if (!result.ok) {
        const { message, status } = result.failure
        setNotice(message ?? m.data_export_failed({ status }), 'error')
        return
      }
      // The route answers with a download, which the client reads as text.
      const document: unknown = result.data
      if (typeof document !== 'string') throw new Error('The server returned an invalid response.')
      downloadTextFile('capacitylens-data.json', document)
    } catch (error) {
      // Report the export failure instead of suggesting that an unavailable backup was saved.
      setNotice(m.data_export_error({ error: resolveErrorMessage(error) }), 'error')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return { busy, exportData }
}
