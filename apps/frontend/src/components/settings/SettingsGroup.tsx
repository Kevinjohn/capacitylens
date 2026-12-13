import { useId } from 'react'
import type { ReactNode } from 'react'
import { SettingsGroupContext } from './settingsGroupContext'

/** Groups related settings under one labelled section. */
export function SettingsGroup({
  title,
  children,
  id,
  description,
}: {
  title: string
  children: ReactNode
  id?: string
  description?: string
}) {
  const headingId = useId()
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-labelledby={headingId}
      className="min-w-0 scroll-mt-4 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <header className="border-b pb-2.5">
        <h2 id={headingId} className="text-base font-semibold">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </header>
      <SettingsGroupContext.Provider value={true}>
        <div className="divide-y">{children}</div>
      </SettingsGroupContext.Provider>
    </section>
  )
}
