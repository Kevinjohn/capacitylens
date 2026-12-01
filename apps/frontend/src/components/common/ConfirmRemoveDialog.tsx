import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from '@/store/useStore'
import { ConfirmDialog } from './dialogs'

/** Props for {@link ConfirmRemoveDialog}. */
export interface ConfirmRemoveDialogProps<T> {
  item: T
  /**
   * `archive` closes as soon as the archive is requested; the request reports its own outcome.
   * `delete` stays open until the deletion succeeds and reports a failure as an error notice.
   */
  removal: 'archive' | 'delete'
  title: string
  message: ReactNode
  remove: (item: T) => Promise<unknown>
  onClose: () => void
}

/** Confirms removing one entity list row, then archives or deletes it. */
export function ConfirmRemoveDialog<T>({
  item,
  removal,
  title,
  message,
  remove,
  onClose,
}: ConfirmRemoveDialogProps<T>) {
  const setNotice = useStore((state) => state.setNotice)
  const removalState = useRef<'idle' | 'removing'>('idle')
  const [busy, setBusy] = useState(false)
  const confirm = async () => {
    if (removalState.current === 'removing') return
    removalState.current = 'removing'
    setBusy(true)
    try {
      await remove(item)
    } catch (error) {
      setNotice(resolveErrorMessage(error), 'error')
      return
    } finally {
      removalState.current = 'idle'
      setBusy(false)
    }
    onClose()
  }
  return (
    <ConfirmDialog
      title={title}
      message={message}
      {...(removal === 'archive' ? { confirmLabel: m.list_archive() } : {})}
      onConfirm={() => {
        if (removal === 'delete') {
          void confirm()
          return
        }
        void remove(item)
        onClose()
      }}
      busy={busy}
      onCancel={() => {
        if (removalState.current === 'removing') return
        onClose()
      }}
    />
  )
}
