import { m } from '@/i18n'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import {
  LIST_PAGE_SIZE,
  buildPageItems,
  resolvePageCount,
  resolvePageRange,
} from './listPaginationModel'

/** The props of {@link ListPagination}: a list whose total is known. */
export interface ListPaginationProps {
  currentPage: number
  total: number
  pageSize?: number
  onPageChange(page: number): void
  /** Names the page navigation when one view holds more than one paginated list. */
  label?: string
}

/**
 * Shows the footer below a paginated list: a muted `Showing 1–25 of 64` summary and numbered page
 * controls. Renders nothing when every row fits on one page, and disables the boundary controls.
 */
export function ListPagination({
  currentPage,
  total,
  pageSize = LIST_PAGE_SIZE,
  onPageChange,
  label,
}: ListPaginationProps) {
  if (total <= pageSize) return null
  const pageCount = resolvePageCount(total, pageSize)
  const page = Math.min(Math.max(1, currentPage), pageCount)
  const { first, last } = resolvePageRange(page, total, pageSize)
  return (
    <ListPaginationBar summary={m.pagination_showing_range({ first, last, total })} label={label}>
      <PaginationItem>
        <PaginationPrevious disabled={page === 1} onClick={() => onPageChange(page - 1)} />
      </PaginationItem>
      {buildPageItems(page, pageCount).map((item) =>
        item.kind === 'ellipsis' ? (
          <PaginationItem key={`ellipsis-${item.key}`}>
            <PaginationEllipsis />
          </PaginationItem>
        ) : (
          <PaginationItem key={item.page}>
            <PaginationLink
              isActive={item.page === page}
              aria-label={m.pagination_page({ page: item.page })}
              onClick={() => {
                if (item.page !== page) onPageChange(item.page)
              }}
            >
              {item.page}
            </PaginationLink>
          </PaginationItem>
        )
      )}
      <PaginationItem>
        <PaginationNext disabled={page === pageCount} onClick={() => onPageChange(page + 1)} />
      </PaginationItem>
    </ListPaginationBar>
  )
}

/** The props of {@link CursorListPagination}: a list read a page at a time by cursor. */
export interface CursorListPaginationProps {
  /** How many rows the page shown holds. */
  shown: number
  hasPrevious: boolean
  hasNext: boolean
  onPrevious(): void
  onNext(): void
  /** Names the page navigation when one view holds more than one paginated list. */
  label?: string
}

/**
 * Shows the footer below a cursor-paged list, whose total is unknown: a muted `Showing 25` summary
 * and Previous and Next. Renders nothing on the first page when no page follows.
 */
export function CursorListPagination({
  shown,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  label,
}: CursorListPaginationProps) {
  if (!hasPrevious && !hasNext) return null
  return (
    <ListPaginationBar summary={m.pagination_showing_count({ count: shown })} label={label}>
      <PaginationItem>
        <PaginationPrevious disabled={!hasPrevious} onClick={onPrevious} />
      </PaginationItem>
      <PaginationItem>
        <PaginationNext disabled={!hasNext} onClick={onNext} />
      </PaginationItem>
    </ListPaginationBar>
  )
}

function ListPaginationBar({
  summary,
  label,
  children,
}: {
  summary: string
  label: string | undefined
  children: React.ReactNode
}) {
  return (
    <div
      data-testid="list-pagination"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
    >
      <p className="text-sm text-muted-foreground">{summary}</p>
      <Pagination className="justify-end" {...(label ? { 'aria-label': label } : {})}>
        <PaginationContent className="flex-wrap">{children}</PaginationContent>
      </Pagination>
    </div>
  )
}
