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
} from './listPagination'

/** A list whose total is known: numbered pages and `Showing 1–25 of 64`. */
interface TotalPaginationProps {
  kind: 'total'
  currentPage: number
  total: number
  pageSize?: number
  onPageChange(page: number): void
  /** Names the page navigation when one view holds more than one paginated list. */
  label?: string
}

/** A cursor-paged list: only `Previous` and `Next`, and `Showing 25`. */
interface CursorPaginationProps {
  kind: 'cursor'
  shownCount: number
  hasPrevious: boolean
  hasNext: boolean
  onPrevious(): void
  onNext(): void
  label?: string
}

/** The props of {@link ListPagination}, for a list with a known total or a cursor-paged one. */
export type ListPaginationProps = TotalPaginationProps | CursorPaginationProps

/**
 * Shows the footer below a paginated list: a muted range summary and the page controls. Renders
 * nothing when every row fits on one page, and disables the boundary controls.
 */
export function ListPagination(props: ListPaginationProps) {
  if (props.kind === 'cursor') return <CursorPagination {...props} />
  return <TotalPagination {...props} />
}

function TotalPagination({
  currentPage,
  total,
  pageSize = LIST_PAGE_SIZE,
  onPageChange,
  label,
}: TotalPaginationProps) {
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

function CursorPagination({
  shownCount,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  label,
}: CursorPaginationProps) {
  if (!hasPrevious && !hasNext) return null
  return (
    <ListPaginationBar summary={m.pagination_showing_count({ count: shownCount })} label={label}>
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
