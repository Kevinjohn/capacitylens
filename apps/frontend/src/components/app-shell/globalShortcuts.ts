import { useEffect } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { isShownByPlanningState } from '@/data/planning/planningNotices'
import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { hasOpenDialog, isTextEntryShortcutOwner } from '@/lib/shortcutFilters'
import { useStore } from '@/store/useStore'
import type { StoreState } from '@/store/types'

interface GlobalShortcutsInput {
  redo: StoreState['redoSchedule']
  setPaletteOpen: Dispatch<SetStateAction<boolean>>
  undo: StoreState['undoSchedule']
}

type PaletteShortcutInput = Pick<GlobalShortcutsInput, 'setPaletteOpen'>
type HistoryShortcutInput = Pick<GlobalShortcutsInput, 'redo' | 'undo'>

function handlePaletteShortcut(event: KeyboardEvent, input: PaletteShortcutInput): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return false
  if (event.isComposing) return true
  if (useStore.getState().dirtyForm) {
    event.preventDefault()
    if (!event.repeat) useStore.getState().setNotice(m.dialog_unsaved_changes())
    return true
  }
  // The palette owns its own toggle; every other dialog keeps the shortcut.
  const palette = document.querySelector('[data-testid="command-palette"]')
  if (hasOpenDialog(palette)) return true
  event.preventDefault()
  if (!event.repeat) input.setPaletteOpen((open) => !open)
  return true
}

function runScheduleHistoryStep(direction: 'undo' | 'redo', step: () => Promise<boolean>): void {
  void step().then(
    (applied) => {
      if (!applied) return
      useStore
        .getState()
        .setNotice(direction === 'undo' ? m.scheduler_undo_done() : m.scheduler_redo_done())
    },
    (error: unknown) => {
      if (isShownByPlanningState(error)) return
      useStore.getState().setNotice(resolveErrorMessage(error), 'error')
    }
  )
}

function handleHistoryShortcut(event: KeyboardEvent, input: HistoryShortcutInput) {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return
  if (event.isComposing || isTextEntryShortcutOwner(event.target) || hasOpenDialog()) return
  if (useStore.getState().dirtyForm) return
  event.preventDefault()
  if (event.shiftKey) runScheduleHistoryStep('redo', input.redo)
  else runScheduleHistoryStep('undo', input.undo)
}

/** Binds the command-palette and schedule undo/redo keyboard shortcuts. */
export function useGlobalShortcuts(input: GlobalShortcutsInput) {
  const { redo, setPaletteOpen, undo } = input
  useEffect(() => {
    const dispatchShortcut = (event: KeyboardEvent) => {
      if (!handlePaletteShortcut(event, { setPaletteOpen })) {
        handleHistoryShortcut(event, { redo, undo })
      }
    }
    window.addEventListener('keydown', dispatchShortcut)
    return () => window.removeEventListener('keydown', dispatchShortcut)
  }, [redo, setPaletteOpen, undo])
}
