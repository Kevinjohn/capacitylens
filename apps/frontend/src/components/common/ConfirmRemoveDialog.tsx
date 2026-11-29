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
  const confirm = async () => {
    try {
      await remove(item)
      onClose()
    } catch (error) {
      setNotice(resolveErrorMessage(error), 'error')
    }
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
      onCancel={onClose}
    />
  )
}
