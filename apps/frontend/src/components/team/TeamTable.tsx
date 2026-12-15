import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function TeamTable({
  title,
  columns,
  testId,
  children,
}: {
  title: string
  /** The final column holds the row actions. */
  columns: readonly string[]
  testId?: string
  children: ReactNode
}) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card focus-visible:outline-ring">
      <table className="w-full text-sm" data-testid={testId}>
        <caption className="sr-only">{title}</caption>
        <thead className="max-md:sr-only">
          <tr className="border-b text-left text-xs text-muted-foreground">
            {columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={cn('px-3 py-2 font-medium', {
                  'text-right': index === columns.length - 1,
                })}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          className={cn(
            'divide-y [&>tr]:bg-card [&>tr]:transition-colors [&>tr:focus-within]:bg-accent/30 [&>tr:hover]:bg-accent/30 md:[&_td]:px-3 md:[&_td]:py-2',
            'max-md:[&>tr]:grid max-md:[&>tr]:grid-cols-[minmax(0,1fr)_auto] max-md:[&>tr]:gap-x-2 max-md:[&>tr]:gap-y-1 max-md:[&>tr]:px-3 max-md:[&>tr]:py-3',
            'max-md:[&_td]:wrap-anywhere max-md:[&_td:last-child]:col-span-full max-md:[&_td:empty]:hidden'
          )}
        >
          {children}
        </tbody>
      </table>
    </div>
  )
}
