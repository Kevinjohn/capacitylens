import { useEffect } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { m } from '@/i18n'
import { hasOpenDialog } from '@/lib/shortcutFilters'
import { useStore } from '@/store/useStore'

interface GlobalShortcutsInput {
  setPaletteOpen: Dispatch<SetStateAction<boolean>>
}

function handlePaletteShortcut(event: KeyboardEvent, input: GlobalShortcutsInput): boolean {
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

/** Binds the command-palette keyboard shortcut. */
export function useGlobalShortcuts(input: GlobalShortcutsInput) {
  const { setPaletteOpen } = input
  useEffect(() => {
    const dispatchShortcut = (event: KeyboardEvent) => {
      handlePaletteShortcut(event, { setPaletteOpen })
    }
    window.addEventListener('keydown', dispatchShortcut)
    return () => window.removeEventListener('keydown', dispatchShortcut)
  }, [setPaletteOpen])
}
