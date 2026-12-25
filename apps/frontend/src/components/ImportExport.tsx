import { useRef } from 'react'
import { useStore } from '@/store/useStore'
import { useCan } from '@/auth/permissionContext'
import { FormDialog } from './common/ui'
import { m } from '@/i18n'
import { Button } from './ui/button'
import { reloadPage } from '@/lib/reloadPage'
import { ImportPreview } from './import-export/ImportPreview'
import { CsvImportDialog } from './import-export/CsvImportDialog'
import { useCsvImportFlow } from './import-export/useCsvImportFlow'
import { useExportOperation } from './import-export/useExportOperation'
import { useImportFlow } from './import-export/useImportFlow'
import { PasswordConfirmationDialog } from '@/auth/PasswordConfirmationDialog'

function ImportProgress({ requiresReload }: { requiresReload: boolean }) {
  return (
    <FormDialog title={m.data_importing_title()} onClose={() => {}} warnOnDirty={false}>
      {requiresReload ? (
        <div className="flex flex-col gap-3">
          <p
            role="alert"
            data-testid="import-reload-required"
            className="text-sm text-muted-foreground"
          >
            {m.data_import_unknown_reload_required()}
          </p>
          <Button type="button" size="sm" onClick={reloadPage}>
            {m.boundary_reload()}
          </Button>
        </div>
      ) : (
        <p tabIndex={0} data-testid="import-busy" className="text-sm text-muted-foreground">
          {m.data_importing_body()}
        </p>
      )}
    </FormDialog>
  )
}

function DataToolControls({
  canImport,
  canImportCsv,
  disabled,
  exportBusy,
  onExport,
  onFile,
  onOpenCsv,
}: {
  canImport: boolean
  canImportCsv: boolean
  disabled: boolean
  exportBusy: boolean
  onExport: () => void
  onFile: (file: File) => void
  onOpenCsv: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          data-testid="export-data"
          onClick={onExport}
          disabled={disabled || exportBusy}
        >
          {m.data_export()}
        </Button>
        {canImportCsv && (
          <Button
            size="sm"
            variant="outline"
            data-testid="import-csv"
            onClick={onOpenCsv}
            disabled={disabled}
          >
            {m.data_csv_import_button()}
          </Button>
        )}
        {canImport && (
          <Button
            size="sm"
            variant="outline"
            data-testid="import-data"
            onClick={() => fileRef.current?.click()}
            disabled={disabled}
          >
            {m.data_import()}
          </Button>
        )}
      </div>
      {canImport && (
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          data-testid="import-input"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onFile(file)
            event.target.value = ''
          }}
        />
      )}
    </>
  )
}

/** Offers scoped data export, additive CSV import and guarded JSON import for the active company. */
export function ImportExport() {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const canImport = useCan('company:import')
  const canImportCsv = useCan('planning:write')
  const {
    state,
    busy,
    selectFile,
    cancelPreview,
    confirmPreview,
    cancelPassword,
    confirmPassword,
  } = useImportFlow(activeCompanyId)
  const csvImport = useCsvImportFlow(activeCompanyId)
  const { busy: exportBusy, exportData } = useExportOperation()
  const showPreview =
    state.kind === 'previewing' || state.kind === 'previewFailed' || state.kind === 'previewReady'
  const preview = state.kind === 'previewReady' ? state.preview : null

  return (
    <div className="flex flex-col gap-3" data-testid="settings-data-tools">
      <DataToolControls
        canImport={canImport}
        canImportCsv={canImportCsv}
        disabled={busy}
        exportBusy={exportBusy}
        onExport={() => void exportData()}
        onFile={(file) => void selectFile(file)}
        onOpenCsv={csvImport.open}
      />

      {csvImport.isOpen && canImportCsv && (
        <CsvImportDialog
          entity={csvImport.entity}
          fileName={csvImport.fileName}
          preview={csvImport.preview}
          error={csvImport.error}
          phase={csvImport.phase}
          onClose={csvImport.close}
          onSelectEntity={csvImport.selectEntity}
          onDownloadTemplate={csvImport.downloadTemplate}
          onSelectFile={(file) => void csvImport.selectFile(file)}
          onSubmit={() => void csvImport.submitImport()}
        />
      )}

      {/* The progress dialog stays open until the import and authoritative reload settle. Its no-op dismissal handler prevents Escape or backdrop interaction from exposing a stale set. */}
      {busy && <ImportProgress requiresReload={state.kind === 'reloadRequired'} />}

      {/* One dialog previews the file and asks to replace the data; the password step follows it. */}
      {showPreview && canImport && state.companyId === activeCompanyId && (
        <FormDialog
          title={m.data_import_confirm_title()}
          onClose={cancelPreview}
          onSubmit={confirmPreview}
          warnOnDirty={false}
          footer={
            <>
              <Button size="sm" type="button" variant="outline" onClick={cancelPreview}>
                {m.form_cancel()}
              </Button>
              {preview && (
                <Button size="sm" type="submit" variant="destructive">
                  {m.data_import_confirm_action()}
                </Button>
              )}
            </>
          }
        >
          <ImportPreview
            fileName={state.pending.name}
            preview={preview}
            error={state.kind === 'previewFailed' ? state.error : null}
          />
        </FormDialog>
      )}
      {state.kind === 'confirmingPassword' && canImport && state.companyId === activeCompanyId && (
        <PasswordConfirmationDialog
          key={state.selection}
          action="import"
          companyId={state.companyId}
          intent={{
            baseRevision: state.preview.baseRevision,
            documentDigest: state.preview.documentDigest,
          }}
          onConfirmed={(confirmationId) => void confirmPassword(confirmationId)}
          onCancel={cancelPassword}
        />
      )}
    </div>
  )
}
