import { useEffect, useReducer, useRef } from 'react'
import { APP_NAME } from '@capacitylens/shared/brand'
import { useStore } from '@/store/useStore'
import { companyDataRequests } from '@/data/companyDataRequests'
import type { ImportPreviewSummary } from '@/data/companyDataRequests'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { reloadPage } from '@/lib/reloadPage'
import { m } from '@/i18n'
import { useServerImport } from './useServerImport'

type Selection = { companyId: string; selection: number }
type PendingImport = { name: string; document: unknown }
type PreviewableImport = Selection & { pending: PendingImport }
type PreviewedImport = PreviewableImport & { preview: ImportPreviewSummary }

type ImportState =
  | { kind: 'idle' }
  | ({ kind: 'reading' } & Selection)
  | ({ kind: 'previewing' } & PreviewableImport)
  | ({ kind: 'previewFailed'; error: string } & PreviewableImport)
  | ({ kind: 'previewReady' } & PreviewedImport)
  | ({ kind: 'confirmingPassword' } & PreviewedImport)
  | ({ kind: 'importing' } & Selection)
  | { kind: 'reloadRequired' }

type ImportEvent =
  | { type: 'companyChanged' }
  | ({ type: 'fileSelected' } & Selection)
  | { type: 'fileRead'; selection: number; pending: PendingImport }
  | { type: 'previewReceived'; selection: number; preview: ImportPreviewSummary }
  | { type: 'previewFailed'; selection: number; error: string }
  | { type: 'cancelled'; selection: number }
  | { type: 'previewConfirmed'; selection: number }
  | { type: 'passwordCancelled'; selection: number; nextSelection: number }
  | { type: 'importStarted'; selection: number; nextSelection: number }
  | { type: 'importSettled'; selection: number; result: 'settled' | 'reloadRequired' }

const idle: ImportState = { kind: 'idle' }

function transitionImport(state: ImportState, event: ImportEvent): ImportState {
  if (state.kind === 'reloadRequired') return state
  if (event.type === 'companyChanged') return idle
  if (event.type === 'fileSelected') {
    if (state.kind === 'importing') return state
    return { kind: 'reading', companyId: event.companyId, selection: event.selection }
  }
  if (state.kind === 'idle' || state.selection !== event.selection) return state

  switch (event.type) {
    case 'fileRead':
      return state.kind === 'reading'
        ? { ...state, kind: 'previewing', pending: event.pending }
        : state
    case 'previewReceived':
      return state.kind === 'previewing'
        ? { ...state, kind: 'previewReady', preview: event.preview }
        : state
    case 'previewFailed':
      return state.kind === 'previewing'
        ? { ...state, kind: 'previewFailed', error: event.error }
        : state
    case 'cancelled':
      return idle
    case 'previewConfirmed':
      return state.kind === 'previewReady' ? { ...state, kind: 'confirmingPassword' } : state
    case 'passwordCancelled':
      return state.kind === 'confirmingPassword'
        ? { ...state, kind: 'previewReady', selection: event.nextSelection }
        : state
    case 'importStarted':
      return state.kind === 'confirmingPassword'
        ? { kind: 'importing', companyId: state.companyId, selection: event.nextSelection }
        : state
    case 'importSettled':
      if (state.kind !== 'importing') return state
      return event.result === 'reloadRequired' ? { kind: 'reloadRequired' } : idle
  }
}

/** Runs the selected file through server preview, password confirmation and apply. */
export function useImportFlow(activeCompanyId: string | null) {
  const [state, dispatch] = useReducer(transitionImport, idle)
  const setNotice = useStore((store) => store.setNotice)
  const selectionRef = useRef(0)
  const reloadOnLeave = useRef(false)
  const busy = state.kind === 'importing' || state.kind === 'reloadRequired'
  const confirmServerImport = useServerImport(busy)

  useEffect(() => {
    const unsubscribe = useStore.subscribe((current, previous) => {
      if (current.activeCompanyId === previous.activeCompanyId) return
      selectionRef.current += 1
      dispatch({ type: 'companyChanged' })
    })
    return () => {
      unsubscribe()
      selectionRef.current += 1
      if (reloadOnLeave.current) reloadPage()
    }
  }, [])

  const isCurrent = ({ selection, companyId }: Selection) =>
    selectionRef.current === selection && useStore.getState().activeCompanyId === companyId

  const selectFile = async (file: File) => {
    const companyId = activeCompanyId
    if (busy || !companyId || useStore.getState().activeCompanyId !== companyId) return

    const scope = { companyId, selection: ++selectionRef.current }
    dispatch({ type: 'fileSelected', ...scope })
    let document: unknown
    try {
      document = JSON.parse(await file.text()) as unknown
    } catch {
      if (!isCurrent(scope)) return

      dispatch({ type: 'cancelled', selection: scope.selection })
      setNotice(m.data_err_invalid_json({ app: APP_NAME }), 'error')
      return
    }
    if (!isCurrent(scope)) return

    dispatch({
      type: 'fileRead',
      selection: scope.selection,
      pending: { name: file.name, document },
    })
    try {
      const preview = await companyDataRequests.readImportPreview(companyId, document)
      if (!isCurrent(scope)) return

      dispatch({ type: 'previewReceived', selection: scope.selection, preview })
    } catch (error) {
      if (!isCurrent(scope)) return

      dispatch({
        type: 'previewFailed',
        selection: scope.selection,
        error: resolveErrorMessage(error),
      })
    }
  }

  const cancelPreview = () => {
    if (
      state.kind !== 'previewing' &&
      state.kind !== 'previewReady' &&
      state.kind !== 'previewFailed'
    ) {
      return
    }
    if (!isCurrent(state)) return

    selectionRef.current += 1
    dispatch({ type: 'cancelled', selection: state.selection })
  }

  const confirmPreview = () => {
    if (state.kind !== 'previewReady' || !isCurrent(state)) return

    dispatch({ type: 'previewConfirmed', selection: state.selection })
  }

  const cancelPassword = () => {
    if (state.kind !== 'confirmingPassword' || !isCurrent(state)) return

    dispatch({
      type: 'passwordCancelled',
      selection: state.selection,
      nextSelection: ++selectionRef.current,
    })
  }

  const confirmPassword = async (confirmationId: string) => {
    if (state.kind !== 'confirmingPassword' || !isCurrent(state)) return

    const nextSelection = ++selectionRef.current
    dispatch({ type: 'importStarted', selection: state.selection, nextSelection })
    const { companyId, pending, preview } = state
    const result = await confirmServerImport({
      companyId,
      document: pending.document,
      baseRevision: preview.baseRevision,
      confirmationId,
    })
    if (!isCurrent({ companyId, selection: nextSelection })) {
      if (result === 'reloadRequired') reloadPage()
      return
    }

    // Record the recovery before rendering it so a concurrent unmount cannot drop the reload.
    reloadOnLeave.current = result === 'reloadRequired'
    dispatch({ type: 'importSettled', selection: nextSelection, result })
  }

  return { state, busy, selectFile, cancelPreview, confirmPreview, cancelPassword, confirmPassword }
}
