import type { ImportPreviewSummary } from '@/data/companyDataRequests'
import { m } from '@/i18n'
import { summarize } from './importExportMessages'

interface ImportPreviewProps {
  /** The name of the selected file. */
  fileName: string
  /** The server's description of the document, or null until it arrives or when it was refused. */
  preview: ImportPreviewSummary | null
  /** The server's reason for refusing the document. */
  error: string | null
}

/**
 * Renders the server's import preview with what replacing the company's data means. It executes
 * nothing; the dialog around it offers the replacement once a preview has arrived.
 */
export function ImportPreview({ fileName, preview, error }: ImportPreviewProps) {
  if (error !== null) {
    return (
      <p role="alert" className="break-words text-sm">
        {error}
      </p>
    )
  }
  if (!preview) return <p role="status">{m.app_loading()}</p>
  const count = Object.values(preview.counts).reduce((total, rows) => total + rows, 0)
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm">
        {m.data_import_preview({ count, company: preview.companyName })}
      </p>
      <p className="text-sm" data-testid="import-replacement-summary">
        {m.data_import_confirm_intro()}
        <span className="font-medium text-ink">{fileName}</span>
        {m.data_import_confirm_mid1()}
        <span className="font-medium text-ink">{m.data_import_confirm_replaces()}</span>
        {m.data_import_confirm_mid2()}
        {summarize(preview.counts)}
        {m.data_import_confirm_outro_server()}
      </p>
      <p className="text-sm text-muted-foreground">{m.data_import_preview_boundary()}</p>
    </div>
  )
}
