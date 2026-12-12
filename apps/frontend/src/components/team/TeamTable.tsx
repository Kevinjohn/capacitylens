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
    <div className="overflow-x-auto border-y focus-visible:outline-ring">
      <table className="w-full text-sm" data-testid={testId}>
        <caption className="sr-only">{title}</caption>
        <thead>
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
        <tbody className="divide-y [&>tr]:transition-colors [&>tr:focus-within]:bg-accent/30 [&>tr:hover]:bg-accent/30 [&_td]:px-3 [&_td]:py-2">
          {children}
        </tbody>
      </table>
    </div>
  )
}
