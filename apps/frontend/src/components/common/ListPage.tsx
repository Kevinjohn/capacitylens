import type { ReactNode } from 'react'
import { m } from '@/i18n'
import { AddButton } from './crudButtons'

/** Provides the shared title, actions, and content layout for list views. */
export function ListPage({
  title,
  addLabel,
  onAdd,
  wide = true,
  children,
}: {
  title: string
  addLabel?: string
  onAdd?: () => void
  wide?: boolean
  children?: ReactNode
}) {
  return (
    <div className={`mx-auto min-w-0 px-4 py-5 sm:p-6 ${wide ? 'max-w-4xl' : 'max-w-3xl'}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{title}</h1>
        {onAdd && <AddButton label={addLabel ?? m.form_add()} onClick={onAdd} />}
      </div>
      {children}
    </div>
  )
}
