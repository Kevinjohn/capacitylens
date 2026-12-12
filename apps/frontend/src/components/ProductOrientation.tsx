import { useEffect, useId, useRef } from 'react'
import { APP_NAME } from '@capacitylens/shared/brand'
import { m } from '@/i18n'
import { Button } from './ui/button'

/** Guides the user to the requested product area. */
export function ProductOrientation({
  focusRequest,
  onDismiss,
}: {
  focusRequest: { sequence: number; delayMs: number }
  onDismiss: () => void
}) {
  const headingId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const focusHeading = () => {
      const heading = headingRef.current
      if (!heading) return
      const scrollIntoView = heading.scrollIntoView as typeof heading.scrollIntoView | undefined
      scrollIntoView?.call(heading, { block: 'nearest' })
      heading.focus()
    }
    if (focusRequest.delayMs === 0) {
      focusHeading()
      return
    }
    const timeout = window.setTimeout(focusHeading, focusRequest.delayMs)
    return () => window.clearTimeout(timeout)
  }, [focusRequest.delayMs, focusRequest.sequence])

  return (
    <section
      role="region"
      aria-labelledby={headingId}
      className="border-b border-line bg-surface px-4 py-4 sm:px-6"
      data-testid="product-orientation"
    >
      <div className="flex items-center justify-between gap-4">
        <h2
          ref={headingRef}
          tabIndex={-1}
          id={headingId}
          className="text-base font-semibold text-ink outline-none focus-visible:underline"
        >
          {m.product_orientation_heading({ app: APP_NAME })}
        </h2>
        <Button size="sm" onClick={onDismiss}>
          {m.product_orientation_dismiss()}
        </Button>
      </div>
      <div className="mt-2 grid gap-2 text-sm leading-5 text-muted-foreground lg:grid-cols-3 lg:gap-6">
        <p>{m.product_orientation_summary()}</p>
        <p>{m.product_orientation_schedule()}</p>
        <p>{m.product_orientation_boundary()}</p>
      </div>
    </section>
  )
}
