import { m } from '@/i18n'
import { ListPage, SectionHelp } from '@/components/common/ui'
import { Button } from '@/components/ui/button'
import { DiagnosticsBuildDetails } from './DiagnosticsBuildDetails'
import { useDiagnosticsViewModel } from './useDiagnosticsViewModel'

/** Shows the privacy-safe support report exactly as it is copied, for Owners and Admins. */
export function DiagnosticsView() {
  const { report, copyState, copyReport, loading } = useDiagnosticsViewModel()
  return (
    <ListPage title={m.diagnostics_title()} wide>
      <div className="flex flex-col gap-6" data-testid="diagnostics-report">
        <section aria-labelledby="diagnostics-report-heading" className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <h2 id="diagnostics-report-heading" className="text-base font-semibold text-ink">
              {m.diagnostics_report_heading()}
            </h2>
            <SectionHelp title={m.diagnostics_report_heading()}>{m.diagnostics_help()}</SectionHelp>
          </div>
          <p className="text-sm text-muted-foreground">{m.diagnostics_description()}</p>
          {loading ? (
            <p
              className="text-sm text-muted-foreground"
              role="status"
              data-testid="diagnostics-loading"
            >
              {m.diagnostics_loading()}
            </p>
          ) : (
            <pre
              data-testid="diagnostics-report-text"
              className="rounded-md border border-line bg-surface p-3 font-mono text-xs whitespace-pre-wrap break-words"
            >
              {report}
            </pre>
          )}
          <div>
            <Button
              size="sm"
              variant="outline"
              data-testid="copy-diagnostics"
              disabled={loading}
              onClick={() => void copyReport()}
            >
              {m.diagnostics_copy()}
            </Button>
          </div>
          {copyState === 'copied' && <p role="status">{m.diagnostics_copied()}</p>}
          {copyState === 'failed' && (
            <p role="status" className="text-danger">
              {m.diagnostics_copy_failed()}
            </p>
          )}
        </section>
        <DiagnosticsBuildDetails />
      </div>
    </ListPage>
  )
}
