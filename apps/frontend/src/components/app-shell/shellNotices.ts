import { useEffect } from 'react'
import { toastManager } from '@/components/ui/toast'
import { useStore } from '@/store/useStore'
import type { StoreState } from '@/store/types'

// Store notices shown as toasts.

function showNoticeToast(notice: NonNullable<StoreState['notice']>, clear: () => void) {
  return toastManager.add({
    description: notice.message,
    type: notice.tone,
    priority: notice.tone === 'error' ? 'high' : 'low',
    timeout: notice.tone === 'error' || notice.tone === 'warning' ? 0 : 4000,
    onClose: clear,
  })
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
      toastManager.close(id)
    }
  }, [notice, setNotice])
}
