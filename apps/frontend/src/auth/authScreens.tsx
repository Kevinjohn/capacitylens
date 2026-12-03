import { PageLoadingState } from '@/components/common/LoadingState'
import { Spinner } from '@/components/ui/spinner'

/** Shows an accessible loading status, optionally as a full-screen overlay. */
export function AuthLoading({ message, overlay = false }: { message: string; overlay?: boolean }) {
  if (!overlay) return <PageLoadingState statusLabel={message} />
  return (
    <div className="fixed inset-0 z-(--z-index-dialog) flex items-center justify-center bg-black/40 p-6">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 rounded-md bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm"
      >
        <Spinner role="presentation" aria-label={undefined} />
        <span>{message}</span>
      </div>
    </div>
  )
}
