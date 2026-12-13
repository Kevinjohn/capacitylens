import { useId } from 'react'
import type { ReactNode } from 'react'

export function TeamSection({
  title,
  focusableHeading,
  description,
  actions,
  testId,
  busy,
  children,
}: {
  title: string
  focusableHeading?: boolean
  description?: string | undefined
  actions?: ReactNode
  testId?: string
  busy?: boolean
  children?: ReactNode
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      aria-busy={busy}
      data-testid={testId}
      className="flex min-w-0 flex-col gap-3 px-4 py-4 sm:px-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 max-w-prose flex-col gap-1">
          <h2
            id={titleId}
            tabIndex={focusableHeading ? -1 : undefined}
            className="text-base font-semibold text-ink"
          >
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  )
}
