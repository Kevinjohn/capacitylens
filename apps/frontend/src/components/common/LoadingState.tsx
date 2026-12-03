import { m } from '@/i18n'
import { Spinner } from '@/components/ui/spinner'

interface LoadingStateProps {
  /** Optional stage-specific status announced to assistive tech while keeping the visible label steady across boot phases. */
  statusLabel?: string
}

function LoadingStatus({ statusLabel }: LoadingStateProps) {
  const visibleLabel = m.app_loading()
  const hasDistinctStatus = statusLabel !== undefined && statusLabel !== visibleLabel
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 text-sm text-muted-foreground"
    >
      <Spinner role="presentation" aria-label={undefined} />
      {hasDistinctStatus ? (
        <>
          <span aria-hidden="true">{visibleLabel}</span>
          <span className="sr-only">{statusLabel}</span>
        </>
      ) : (
        <span>{visibleLabel}</span>
      )}
    </div>
  )
}

/** Full-viewport loading screen matching the pre-React boot loader in index.html. */
export function PageLoadingState({ statusLabel }: LoadingStateProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <LoadingStatus {...(statusLabel ? { statusLabel } : {})} />
    </main>
  )
}

/** Content-area loading indicator used inside the application shell while a route or read settles. */
export function ContentLoadingState({ statusLabel }: LoadingStateProps) {
  return (
    <div className="flex h-full min-h-40 items-center justify-center p-6">
      <LoadingStatus {...(statusLabel ? { statusLabel } : {})} />
    </div>
  )
}
