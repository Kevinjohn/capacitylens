import type * as React from 'react'
import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from 'lucide-react'

import { m } from '@/i18n'
import { cn } from '@/lib/cn'
import { buttonVariants } from '@/components/ui/button'

// Local shadcn deviation: page controls are buttons rather than links, because list pages are
// component state and never URLs, and the labels come from the message catalogue. They stay
// focusable when disabled, so reaching the last page with Next keeps keyboard focus on it.

/** Renders the navigation landmark that holds a list's page controls. */
function Pagination({ className, ...props }: React.ComponentProps<'nav'>) {
  return (
    <nav
      aria-label={m.pagination_label()}
      data-slot="pagination"
      className={cn('flex', className)}
      {...props}
    />
  )
}

/** Renders the list of page controls. */
function PaginationContent({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex flex-row items-center gap-1', className)}
      {...props}
    />
  )
}

/** Renders one entry in the list of page controls. */
function PaginationItem(props: React.ComponentProps<'li'>) {
  return <li data-slot="pagination-item" {...props} />
}

type PaginationButtonProps = {
  isActive?: boolean
  size?: 'default' | 'sm' | 'icon' | 'icon-sm'
  className?: string
} & Omit<React.ComponentProps<typeof ButtonPrimitive>, 'className'>

/** Renders a page button; the active page carries `aria-current="page"`. */
function PaginationLink({
  className,
  isActive,
  size = 'icon-sm',
  ...props
}: PaginationButtonProps) {
  return (
    <ButtonPrimitive
      focusableWhenDisabled
      aria-current={isActive ? 'page' : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(
        buttonVariants({ variant: isActive ? 'outline' : 'ghost', size }),
        'data-disabled:pointer-events-none data-disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}

/** Renders the button that moves to the previous page. */
function PaginationPrevious({ className, ...props }: PaginationButtonProps) {
  return (
    <PaginationLink size="sm" className={cn('gap-1 px-2.5', className)} {...props}>
      <ChevronLeftIcon aria-hidden="true" />
      <span>{m.pagination_previous()}</span>
    </PaginationLink>
  )
}

/** Renders the button that moves to the next page. */
function PaginationNext({ className, ...props }: PaginationButtonProps) {
  return (
    <PaginationLink size="sm" className={cn('gap-1 px-2.5', className)} {...props}>
      <span>{m.pagination_next()}</span>
      <ChevronRightIcon aria-hidden="true" />
    </PaginationLink>
  )
}

/** Marks page numbers left out of a compact page list. */
function PaginationEllipsis({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      data-slot="pagination-ellipsis"
      className={cn('flex size-8 items-center justify-center', className)}
      {...props}
    >
      <MoreHorizontalIcon className="size-4" />
    </span>
  )
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
}
