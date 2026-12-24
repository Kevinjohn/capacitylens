import { useEffect, useState } from 'react'
import type { buildMasqueradeBannerContent } from './masqueradeBannerContent'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { m } from '@/i18n'
import { reconcileMasqueradeStatus } from '@/auth/companyTransition'
import { masqueradeModel } from '@/auth/masqueradeModelInstance'

const masqueradeButtonClassName =
  'border-white/70 bg-transparent text-white hover:bg-white/15 hover:text-white'

const EXPIRY_RETRY_BASE_MS = 5_000
const EXPIRY_RETRY_MAX_MS = 30_000

/** Names the member being viewed, its expiry, and the control to end the view. */
export function MasqueradeBanner({
  banner,
}: {
  banner: Exclude<ReturnType<typeof buildMasqueradeBannerContent>, null>
}) {
  const [ending, setEnding] = useState(false)

  useEffect(() => {
    const deadline = banner.deadline
    if (!deadline) return
    let cancelled = false
    let timer: number | undefined
    let retryDelayMs = EXPIRY_RETRY_BASE_MS

    const scheduleRetry = () => {
      if (cancelled) return
      const delay = retryDelayMs
      retryDelayMs = Math.min(retryDelayMs * 2, EXPIRY_RETRY_MAX_MS)
      timer = window.setTimeout(checkDeadline, delay)
    }

    const checkDeadline = () => {
      if (cancelled) return
      const remaining = Date.parse(deadline) - Date.now()
      if (remaining > 0) {
        timer = window.setTimeout(checkDeadline, Math.min(remaining, 2_147_483_647))
        return
      }
      void reconcileMasqueradeStatus()
        .then(() => {
          // If the banner is still mounted with the same past deadline (for example when the
          // browser clock is slightly ahead of the server), keep polling with bounded backoff.
          scheduleRetry()
        })
        .catch((error) => {
          console.warn('Masquerade expiry status could not be refreshed', error)
          scheduleRetry()
        })
    }
    checkDeadline()
    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [banner.deadline])

  const handleEnd = async () => {
    if (ending) return
    setEnding(true)
    const ended = await masqueradeModel.end('explicit')
    if (!ended) setEnding(false)
  }

  return (
    <Alert
      role="status"
      data-testid="masquerade-banner"
      className="rounded-none border-x-0 border-t-0 border-danger bg-danger text-white *:data-[slot=alert-description]:text-white"
    >
      <AlertDescription className="flex w-full grid-cols-none flex-row items-center justify-between gap-3">
        <span>
          {banner.label}
          {banner.deadline && (
            <span className="ml-2 font-normal">
              {m.app_masquerade_expires({
                time: new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(
                  new Date(banner.deadline)
                ),
              })}
            </span>
          )}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={ending}
          className={masqueradeButtonClassName}
          onClick={() => void handleEnd()}
        >
          {banner.endLabel}
        </Button>
      </AlertDescription>
    </Alert>
  )
}
