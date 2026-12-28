import { useEffect, useRef, useState } from 'react'
import { CSV_MAX_BYTES, buildCsvTemplate } from '@capacitylens/shared/data/csvImport'
import type { CsvImportEntity } from '@capacitylens/shared/data/csvImport'
import { companyDataRequests } from '@/data/companyDataRequests'
import type { CsvImportPreviewSummary, CsvImportReply } from '@/data/companyDataRequests'
import { downloadTextFile } from '@/lib/download'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { runSuspendedReplacement } from '@/store/suspendedReplacement'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'

type CsvImportPhase = 'idle' | 'previewing' | 'importing'
type PendingImportPayload = { kind: 'csv'; csv: string } | { kind: 'file'; file: File }

function isZipWorkbookSignature(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  )
}

function isLegacyExcelSignature(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  )
}

async function readValidatedSpreadsheetFile(
  file: File
): Promise<
  { kind: 'csv'; text: string } | { kind: 'xlsx'; file: File } | { kind: 'error'; message: string }
> {
  if (typeof file.arrayBuffer === 'function') {
    const rawBuffer = await file.arrayBuffer()
    const bytes = new Uint8Array(rawBuffer)
    if (bytes.byteLength === 0) {
      return { kind: 'error', message: m.data_csv_file_empty() }
    }
    if (isLegacyExcelSignature(bytes)) {
      return { kind: 'error', message: m.data_csv_file_workbook() }
    }
    if (isZipWorkbookSignature(bytes)) {
      return { kind: 'xlsx', file }
    }
    for (const byte of bytes) {
      if (byte === 0) {
        return { kind: 'error', message: m.data_csv_file_binary() }
      }
    }
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      return { kind: 'csv', text }
    } catch {
      return { kind: 'error', message: m.data_csv_file_invalid_utf8() }
    }
  }
  const text = await file.text()
  if (text.includes('\0')) {
    return { kind: 'error', message: m.data_csv_file_binary() }
  }
  return { kind: 'csv', text }
}

function buildSkippedSuffix(skipped: number): string {
  if (skipped === 0) return ''
  return skipped === 1
    ? m.data_csv_skipped_suffix_one()
    : m.data_csv_skipped_suffix_other({ count: skipped })
}

function buildCommittedNotice(reply: CsvImportReply): string {
  const { created, skipped, changed } = reply.data
  if (!changed || created === 0) return m.data_csv_nothing_changed()
  const skippedSuffix = buildSkippedSuffix(skipped)
  return created === 1
    ? m.data_csv_imported_one({ skipped: skippedSuffix })
    : m.data_csv_imported_other({ count: created, skipped: skippedSuffix })
}

/** Manages entity selection, template download, server dry-run preview and apply for CSV imports. */
export function useCsvImportFlow(activeCompanyId: string | null) {
  const setNotice = useStore((state) => state.setNotice)
  const [isOpen, setIsOpen] = useState(false)
  const [entity, setEntity] = useState<CsvImportEntity>('people')
  const [fileName, setFileName] = useState<string | null>(null)
  const [pendingUpload, setPendingUpload] = useState<PendingImportPayload | null>(null)
  const [preview, setPreview] = useState<CsvImportPreviewSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<CsvImportPhase>('idle')
  const selectionRef = useRef(0)

  const clearSelection = () => {
    selectionRef.current += 1
    setFileName(null)
    setPendingUpload(null)
    setPreview(null)
    setError(null)
    setPhase('idle')
  }

  useEffect(() => {
    const unsubscribe = useStore.subscribe((current, previous) => {
      if (current.activeCompanyId === previous.activeCompanyId) return
      selectionRef.current += 1
      setIsOpen(false)
      setFileName(null)
      setPendingUpload(null)
      setPreview(null)
      setError(null)
      setPhase('idle')
    })
    return () => {
      unsubscribe()
      selectionRef.current += 1
    }
  }, [])

  const open = () => {
    if (!activeCompanyId) return
    clearSelection()
    setIsOpen(true)
  }

  const close = () => {
    if (phase === 'importing') return
    clearSelection()
    setIsOpen(false)
  }

  const selectEntity = (next: CsvImportEntity) => {
    if (phase === 'importing') return
    setEntity(next)
    clearSelection()
  }

  const downloadTemplate = () => {
    const template = buildCsvTemplate(entity)
    try {
      downloadTextFile(template.filename, template.content, 'text/csv;charset=utf-8')
    } catch (downloadError) {
      // Surface browser download failure as an error notice instead of dropping it silently.
      setNotice(resolveErrorMessage(downloadError), 'error')
    }
  }

  const selectFile = async (file: File) => {
    const companyId = activeCompanyId
    if (!companyId || phase === 'importing') return
    const selection = ++selectionRef.current
    setFileName(file.name)
    setPreview(null)
    setError(null)

    if (file.size > CSV_MAX_BYTES) {
      // This file replaces any earlier one still being checked, so that check is over too.
      setPhase('idle')
      setPendingUpload(null)
      setError(m.data_csv_file_too_large({ limitKiB: Math.round(CSV_MAX_BYTES / 1024) }))
      return
    }

    setPhase('previewing')
    let payload: PendingImportPayload
    try {
      const inspected = await readValidatedSpreadsheetFile(file)
      if (selectionRef.current !== selection) return
      if (inspected.kind === 'error') {
        setPhase('idle')
        setPendingUpload(null)
        setError(inspected.message)
        return
      }
      if (inspected.kind === 'xlsx') {
        payload = { kind: 'file', file: inspected.file }
      } else {
        if (inspected.text.trim().length === 0) {
          setPhase('idle')
          setPendingUpload(null)
          setError(m.data_csv_file_empty())
          return
        }
        payload = { kind: 'csv', csv: inspected.text }
      }
    } catch (readError) {
      // Surface local file read failures in the dialog so the user can retry or pick another file.
      if (selectionRef.current !== selection) return
      setPhase('idle')
      setError(resolveErrorMessage(readError))
      return
    }
    if (selectionRef.current !== selection) return

    setPendingUpload(payload)
    try {
      const summary = await companyDataRequests.readCsvImportPreview(
        companyId,
        payload.kind === 'file' ? { entity, file: payload.file } : { entity, csv: payload.csv }
      )
      if (selectionRef.current !== selection) return
      setPreview(summary)
      setPhase('idle')
    } catch (previewError) {
      // Show the server's validation refusal in the dialog while keeping the selected filename visible.
      if (selectionRef.current !== selection) return
      setPhase('idle')
      setError(resolveErrorMessage(previewError))
    }
  }

  const submitImport = async () => {
    const companyId = activeCompanyId
    if (!companyId || !pendingUpload || !preview || phase !== 'idle') return
    if (preview.counts.error > 0 || preview.counts.create === 0) return

    setPhase('importing')
    setError(null)
    try {
      const outcome = await runSuspendedReplacement({
        send: () =>
          companyDataRequests.applyCsvImport(
            companyId,
            pendingUpload.kind === 'file'
              ? { entity, file: pendingUpload.file, baseRevision: preview.baseRevision }
              : { entity, csv: pendingUpload.csv, baseRevision: preview.baseRevision }
          ),
        recovery: 'refresh',
        isChanged: (reply) => reply.data.changed,
      })
      switch (outcome.kind) {
        case 'blocked':
          setPhase('idle')
          setNotice(m.data_csv_blocked_unsynced(), 'error')
          return
        case 'departed':
          setPhase('idle')
          setIsOpen(false)
          return
        case 'refused':
          setPhase('idle')
          setError(outcome.message ?? m.data_csv_failed({ status: outcome.status }))
          return
        case 'uncertain':
          setPhase('idle')
          setIsOpen(false)
          setNotice(
            outcome.reloadRequired
              ? m.data_csv_unknown_reload_required()
              : m.data_csv_unknown_reloaded(),
            outcome.reloadRequired ? 'error' : 'warning'
          )
          return
        case 'committed':
          clearSelection()
          setIsOpen(false)
          if (outcome.reloadRequired) {
            setNotice(m.data_csv_refresh_failed(), 'warning')
            return
          }
          setNotice(buildCommittedNotice(outcome.data))
          return
      }
    } catch (applyError) {
      // Surface unexpected client-side errors in the dialog so the user is never stuck in importing state.
      setPhase('idle')
      setError(resolveErrorMessage(applyError) || m.data_csv_failed({ status: 0 }))
    }
  }

  return {
    isOpen,
    entity,
    fileName,
    preview,
    error,
    phase,
    open,
    close,
    selectEntity,
    downloadTemplate,
    selectFile,
    submitImport,
  }
}
