import * as React from 'react'
import { cn } from '@/lib/cn'

/** Renders the command menu surface. */
function Command({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="command"
      className={cn('flex h-full w-full flex-col overflow-hidden bg-elevated text-ink', className)}
      {...props}
    />
  )
}

/** Renders the command search combobox. */
function CommandInput({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      data-slot="command-input"
      role="combobox"
      aria-autocomplete="list"
      aria-expanded="true"
      className={cn(
        'min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}

/** Renders the command results listbox. */
function CommandList({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="command-list"
      role="listbox"
      className={cn('overflow-x-hidden overflow-y-auto py-1', className)}
      {...props}
    />
  )
}

/** Groups commands under an accessible heading. */
function CommandGroup({
  heading,
  children,
  className,
  ...props
}: React.ComponentProps<'div'> & { heading: string }) {
  const headingId = React.useId()
  return (
    <div
      data-slot="command-group"
      role="group"
      aria-labelledby={headingId}
      className={cn('overflow-hidden text-ink', className)}
      {...props}
    >
      <div
        id={headingId}
        className="px-3 pt-3 pb-1 text-2xs font-semibold tracking-wide text-faint uppercase"
      >
        {heading}
      </div>
      {children}
    </div>
  )
}

/** Renders a command option while keeping keyboard focus on the combobox. */
function CommandItem({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="command-item"
      role="option"
      className={cn(
        'relative flex cursor-pointer items-center gap-3 px-4 py-2 text-sm text-ink outline-none transition-colors select-none aria-selected:bg-brand-soft aria-selected:text-ink',
        className
      )}
      {...props}
    />
  )
}

export { Command, CommandInput, CommandList, CommandGroup, CommandItem }
