import { useMemo, useRef, useState } from 'react'
import type { CsvImportEntity, CsvRowOutcome } from '@capacitylens/shared/data/csvImport'
import type { CsvImportPreviewSummary } from '@/data/companyDataRequests'
import { FormDialog, SegmentedControl } from '@/components/common/ui'
import { ListPagination } from '@/components/common/ListPagination'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { LIST_PAGE_SIZE, resolvePageCount } from '@/components/common/listPaginationModel'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { m } from '@/i18n'

interface CsvImportDialogProps {
  entity: CsvImportEntity
  fileName: string | null
  preview: CsvImportPreviewSummary | null
  error: string | null
  phase: 'idle' | 'previewing' | 'importing'
  onClose: () => void
  onSelectEntity: (entity: CsvImportEntity) => void
  onDownloadTemplate: () => void
  onSelectFile: (file: File) => void
  onSubmit: () => void
}

interface ColumnGuideRow {
  column: string
  required: boolean
  format: string
  aliases: string | null
}

function entityHint(entity: CsvImportEntity): string {
  switch (entity) {
    case 'people':
      return m.data_csv_entity_hint_people()
    case 'clients':
      return m.data_csv_entity_hint_clients()
    case 'projects':
      return m.data_csv_entity_hint_projects()
  }
}

function columnGuideRows(entity: CsvImportEntity): ColumnGuideRow[] {
  switch (entity) {
    case 'people':
      return [
        {
          column: 'name',
          required: true,
          format: m.data_csv_guide_people_name_format(),
          aliases: m.data_csv_guide_people_name_aliases(),
        },
        {
          column: 'job_title',
          required: false,
          format: m.data_csv_guide_people_job_title_format(),
          aliases: m.data_csv_guide_people_job_title_aliases(),
        },
        {
          column: 'employment_type',
          required: false,
          format: m.data_csv_guide_people_employment_format(),
          aliases: m.data_csv_guide_people_employment_aliases(),
        },
        {
          column: 'engagement',
          required: false,
          format: m.data_csv_guide_people_engagement_format(),
          aliases: null,
        },
        {
          column: 'working_hours_per_day',
          required: false,
          format: m.data_csv_guide_people_hours_format(),
          aliases: m.data_csv_guide_people_hours_aliases(),
        },
        {
          column: 'working_days',
          required: false,
          format: m.data_csv_guide_people_days_format(),
          aliases: m.data_csv_guide_people_days_aliases(),
        },
        {
          column: 'discipline',
          required: false,
          format: m.data_csv_guide_people_discipline_format(),
          aliases: m.data_csv_guide_people_discipline_aliases(),
        },
        {
          column: 'colour',
          required: false,
          format: m.data_csv_guide_colour_format(),
          aliases: m.data_csv_guide_colour_aliases(),
        },
      ]
    case 'clients':
      return [
        {
          column: 'name',
          required: true,
          format: m.data_csv_guide_clients_name_format(),
          aliases: m.data_csv_guide_clients_name_aliases(),
        },
        {
          column: 'colour',
          required: false,
          format: m.data_csv_guide_colour_format(),
          aliases: m.data_csv_guide_colour_aliases(),
        },
      ]
    case 'projects':
      return [
        {
          column: 'name',
          required: true,
          format: m.data_csv_guide_projects_name_format(),
          aliases: m.data_csv_guide_projects_name_aliases(),
        },
        {
          column: 'client',
          required: true,
          format: m.data_csv_guide_projects_client_format(),
          aliases: m.data_csv_guide_projects_client_aliases(),
        },
        {
          column: 'colour',
          required: false,
          format: m.data_csv_guide_colour_format(),
          aliases: m.data_csv_guide_colour_aliases(),
        },
      ]
  }
}

function CsvFormatGuide({
  entity,
  defaultOpen,
}: {
  entity: CsvImportEntity
  defaultOpen: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const rows = columnGuideRows(entity)

  return (
    <div className="rounded-md border border-line bg-muted/30" data-testid="csv-format-guide">
      <button
        type="button"
        data-testid="csv-format-guide-toggle"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-ink hover:bg-muted/50"
      >
        <span>{m.data_csv_guide_toggle()}</span>
        <span aria-hidden="true" className="text-muted-foreground">
          {open ? '▾' : '▸'}
        </span>
      </button>

      {open && (
        <div
          className="flex flex-col gap-3 border-t border-line px-3 py-2.5"
          data-testid="csv-format-guide-body"
        >
          <div className="max-h-52 overflow-auto rounded border border-line bg-surface">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-muted/80 text-muted-foreground">
                <tr className="border-b border-line">
                  <th scope="col" className="px-2.5 py-1.5 font-medium">
                    {m.data_csv_guide_col_header()}
                  </th>
                  <th scope="col" className="px-2.5 py-1.5 font-medium">
                    {m.data_csv_guide_col_format()}
                  </th>
                  <th scope="col" className="px-2.5 py-1.5 font-medium">
                    {m.data_csv_guide_col_aliases()}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.column} className="border-b border-line last:border-b-0">
                    <td className="whitespace-nowrap px-2.5 py-1.5 align-top">
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono text-[11px] font-medium text-ink">
                          {row.column}
                        </code>
                        <Badge variant={row.required ? 'default' : 'secondary'}>
                          {row.required ? m.data_csv_guide_required() : m.data_csv_guide_optional()}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 align-top text-muted-foreground">{row.format}</td>
                    <td className="px-2.5 py-1.5 align-top text-muted-foreground">
                      {row.aliases ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-xs text-muted-foreground">
            <li>{m.data_csv_guide_tip_preview()}</li>
            <li>{m.data_csv_guide_tip_additive()}</li>
            <li>{m.data_csv_guide_tip_extra()}</li>
            <li>{m.data_csv_guide_tip_export()}</li>
          </ul>
        </div>
      )}
    </div>
  )
}

function outcomeBadgeVariant(outcome: CsvRowOutcome): 'default' | 'secondary' | 'danger' {
  switch (outcome) {
    case 'create':
      return 'default'
    case 'skip':
      return 'secondary'
    case 'error':
      return 'danger'
  }
}

function outcomeLabel(outcome: CsvRowOutcome): string {
  switch (outcome) {
    case 'create':
      return m.data_csv_outcome_create()
    case 'skip':
      return m.data_csv_outcome_skip()
    case 'error':
      return m.data_csv_outcome_error()
  }
}

function outcomeSortRank(outcome: CsvRowOutcome): number {
  switch (outcome) {
    case 'error':
      return 0
    case 'create':
      return 1
    case 'skip':
      return 2
  }
}

function CsvPreviewTable({ preview }: { preview: CsvImportPreviewSummary }) {
  const [query, setQuery] = useState('')
  const [errorsOnly, setErrorsOnly] = useState(false)
  const [page, setPage] = useState(1)
  const searchRef = useRef<HTMLInputElement>(null)
  const trimmed = query.trim().toLowerCase()

  const orderedRows = useMemo(
    () =>
      [...preview.rows].sort(
        (a, b) =>
          outcomeSortRank(a.outcome) - outcomeSortRank(b.outcome) || a.rowNumber - b.rowNumber
      ),
    [preview.rows]
  )
  const filteredRows = useMemo(() => {
    const base = errorsOnly ? orderedRows.filter((row) => row.outcome === 'error') : orderedRows
    if (!trimmed) return base
    return base.filter(
      (row) =>
        row.label.toLowerCase().includes(trimmed) ||
        (row.reason ?? '').toLowerCase().includes(trimmed) ||
        row.outcome.includes(trimmed) ||
        String(row.rowNumber).includes(trimmed)
    )
  }, [errorsOnly, orderedRows, trimmed])

  const pageCount = resolvePageCount(filteredRows.length, LIST_PAGE_SIZE)
  const safePage = Math.min(page, pageCount)
  const visibleRows = filteredRows.slice((safePage - 1) * LIST_PAGE_SIZE, safePage * LIST_PAGE_SIZE)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1" data-testid="csv-preview-summary">
        <p role="status" className="text-sm font-medium text-ink">
          {m.data_csv_preview_summary(preview.counts)}
        </p>
        {preview.counts.disciplines > 0 && (
          <p className="text-xs text-muted-foreground">
            {preview.counts.disciplines === 1
              ? m.data_csv_preview_disciplines_one()
              : m.data_csv_preview_disciplines_other({ count: preview.counts.disciplines })}
          </p>
        )}
        {preview.ignoredHeaders.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {m.data_csv_preview_ignored_columns({ columns: preview.ignoredHeaders.join(', ') })}
          </p>
        )}
        {preview.counts.error > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert" className="text-sm text-destructive">
              {m.data_csv_preview_fix_errors()}
            </p>
            {preview.rows.length > preview.counts.error && (
              <Button
                size="sm"
                type="button"
                variant={errorsOnly ? 'default' : 'outline'}
                data-testid="csv-preview-errors-only"
                aria-pressed={errorsOnly}
                onClick={() => {
                  setErrorsOnly((current) => !current)
                  setPage(1)
                }}
              >
                {errorsOnly
                  ? m.data_csv_preview_show_all({ count: preview.rows.length })
                  : m.data_csv_preview_errors_only({ count: preview.counts.error })}
              </Button>
            )}
          </div>
        )}
        {preview.counts.error === 0 && preview.counts.create === 0 && (
          <p className="text-sm text-muted-foreground">{m.data_csv_preview_nothing_to_add()}</p>
        )}
      </div>

      {preview.rows.length > 10 && (
        <ListSearchInput
          inputRef={searchRef}
          value={query}
          onValueChange={(next) => {
            setQuery(next)
            setPage(1)
          }}
          label={m.data_csv_preview_search_label()}
          placeholder={m.data_csv_preview_search_placeholder()}
        />
      )}

      {filteredRows.length === 0 && trimmed ? (
        <ListSearchNoMatches
          onClear={() => {
            setQuery('')
            setPage(1)
            searchRef.current?.focus()
          }}
        >
          {m.data_csv_preview_no_matches()}
        </ListSearchNoMatches>
      ) : (
        <div className="max-h-72 overflow-y-auto rounded-md border border-line">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-muted/80 text-muted-foreground">
              <tr className="border-b border-line">
                <th scope="col" className="px-2.5 py-2 font-medium">
                  {m.data_csv_col_row()}
                </th>
                <th scope="col" className="px-2.5 py-2 font-medium">
                  {m.data_csv_col_record()}
                </th>
                <th scope="col" className="px-2.5 py-2 font-medium">
                  {m.data_csv_col_outcome()}
                </th>
                <th scope="col" className="px-2.5 py-2 font-medium">
                  {m.data_csv_col_details()}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.rowNumber} className="border-b border-line last:border-b-0">
                  <td className="px-2.5 py-1.5 font-mono text-muted-foreground">{row.rowNumber}</td>
                  <td className="px-2.5 py-1.5 font-medium text-ink">{row.label}</td>
                  <td className="px-2.5 py-1.5">
                    <Badge variant={outcomeBadgeVariant(row.outcome)}>
                      {outcomeLabel(row.outcome)}
                    </Badge>
                  </td>
                  <td className="px-2.5 py-1.5 text-muted-foreground">{row.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ListPagination
        currentPage={safePage}
        total={filteredRows.length}
        pageSize={LIST_PAGE_SIZE}
        onPageChange={setPage}
      />
    </div>
  )
}

/** Dialog for downloading starter templates, validating a CSV dry-run preview and importing rows. */
export function CsvImportDialog({
  entity,
  fileName,
  preview,
  error,
  phase,
  onClose,
  onSelectEntity,
  onDownloadTemplate,
  onSelectFile,
  onSubmit,
}: CsvImportDialogProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const busy = phase === 'importing'
  const canApply =
    preview !== null && preview.counts.error === 0 && preview.counts.create > 0 && phase === 'idle'

  const entityOptions: Array<{ value: CsvImportEntity; label: string }> = [
    { value: 'people', label: m.data_csv_entity_people() },
    { value: 'clients', label: m.data_csv_entity_clients() },
    { value: 'projects', label: m.data_csv_entity_projects() },
  ]

  const confirmLabel =
    phase === 'importing'
      ? m.data_csv_importing()
      : preview && preview.counts.create === 1
        ? m.data_csv_confirm_one()
        : m.data_csv_confirm_other({ count: preview?.counts.create ?? 0 })

  return (
    <FormDialog
      title={m.data_csv_dialog_title()}
      onClose={onClose}
      // Enter in the preview filter submits the form, and an import cannot be undone, so only the
      // button imports.
      onSubmit={() => {}}
      warnOnDirty={false}
      footer={
        <>
          <Button size="sm" type="button" variant="outline" onClick={onClose} disabled={busy}>
            {m.form_cancel()}
          </Button>
          <Button
            size="sm"
            type="button"
            data-testid="csv-import-submit"
            onClick={onSubmit}
            disabled={!canApply}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{m.data_csv_dialog_intro()}</p>

        <div className="flex flex-col gap-1.5">
          <span id="csv-import-entity-label" className="text-xs font-medium text-ink">
            {m.data_csv_entity_label()}
          </span>
          <SegmentedControl
            value={entity}
            onChange={onSelectEntity}
            options={entityOptions}
            ariaLabelledby="csv-import-entity-label"
            disabled={busy}
          />
          <p className="text-xs text-muted-foreground" data-testid="csv-entity-hint">
            {entityHint(entity)}
          </p>
        </div>

        {/* Open by default so users see every expected column & format immediately; collapses once a preview loads. */}
        <CsvFormatGuide
          key={`${entity}:${preview === null ? 'guide' : 'preview'}`}
          entity={entity}
          defaultOpen={preview === null}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            type="button"
            variant="outline"
            data-testid="csv-download-template"
            onClick={onDownloadTemplate}
            disabled={busy}
          >
            {m.data_csv_download_template()}
          </Button>
          <Button
            size="sm"
            type="button"
            variant="outline"
            data-testid="csv-choose-file"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
          >
            {m.data_csv_choose_file()}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            data-testid="csv-import-input"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onSelectFile(file)
              event.target.value = ''
            }}
          />
        </div>

        {fileName && (
          <p className="text-xs text-muted-foreground">{m.data_csv_selected_file({ fileName })}</p>
        )}

        {phase === 'previewing' && (
          <p role="status" className="text-sm text-muted-foreground">
            {m.data_csv_preview_loading()}
          </p>
        )}

        {error && (
          <p
            role="alert"
            data-testid="csv-import-error"
            className="break-words text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {preview && (
          <CsvPreviewTable
            key={`${preview.entity}:${preview.baseRevision}:${fileName ?? ''}`}
            preview={preview}
          />
        )}
      </div>
    </FormDialog>
  )
}
