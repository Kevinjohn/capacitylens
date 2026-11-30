import { useEffect } from 'react'
import { toast } from 'sonner'
import { useStore } from '@/store/useStore'
import type { StoreState } from '@/store/types'

// Store notices shown as toasts.

function showNoticeToast(notice: NonNullable<StoreState['notice']>, clear: () => void) {
  if (notice.tone === 'error') {
    return toast.error(notice.message, { duration: Infinity, onDismiss: clear })
  }
  if (notice.tone === 'warning') {
    return toast(notice.message, { duration: Infinity, onDismiss: clear })
  }
  return toast(notice.message, { duration: 4000, onDismiss: clear, onAutoClose: clear })
}

/** Shows the store notice as a toast and clears it when the toast is dismissed. */
export function useNoticeBridge(notice: StoreState['notice'], setNotice: StoreState['setNotice']) {
  useEffect(() => {
    if (!notice) return
    const currentNotice = notice
    const clear = () => {
      if (useStore.getState().notice === currentNotice) setNotice(null)
    }
    const id = showNoticeToast(currentNotice, clear)
    return () => {
      toast.dismiss(id)
    }
  }, [notice, setNotice])
}
