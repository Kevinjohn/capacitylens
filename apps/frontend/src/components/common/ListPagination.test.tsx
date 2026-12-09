import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { m } from '@/i18n'
import { CursorListPagination, ListPagination } from './ListPagination'

describe('ListPagination', () => {
  it('renders nothing while every row fits on one page', () => {
    const { container } = render(
      <ListPagination currentPage={1} total={25} onPageChange={vi.fn()} />
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the range, marks the current page and disables the boundary control', () => {
    const onPageChange = vi.fn()
    render(<ListPagination currentPage={3} total={64} onPageChange={onPageChange} />)

    expect(
      screen.getByText(m.pagination_showing_range({ first: 51, last: 64, total: 64 }))
    ).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: m.pagination_label() })).toBeInTheDocument()
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    const current = screen.getByRole('button', { name: m.pagination_page({ page: 3 }) })
    expect(current).toHaveAttribute('aria-current', 'page')
    expect(
      screen.getByRole('button', { name: m.pagination_page({ page: 1 }) })
    ).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('button', { name: /Next/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: /Previous/ })).toBeEnabled()

    // The boundary control keeps keyboard focus, as when Next has just reached the last page.
    const next = screen.getByRole('button', { name: /Next/ })
    next.focus()
    expect(next).toHaveFocus()
    fireEvent.click(next)
    fireEvent.click(screen.getByRole('button', { name: /Previous/ }))
    fireEvent.click(screen.getByRole('button', { name: m.pagination_page({ page: 1 }) }))
    fireEvent.click(current)
    expect(onPageChange.mock.calls).toEqual([[2], [1]])
  })
})

describe('CursorListPagination', () => {
  it('renders nothing on the first page when no page follows', () => {
    const { container } = render(
      <CursorListPagination
        shown={3}
        hasPrevious={false}
        hasNext={false}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows how many rows the page holds and disables the boundary control', () => {
    const onPrevious = vi.fn()
    const onNext = vi.fn()
    render(
      <CursorListPagination
        shown={25}
        hasPrevious={false}
        hasNext
        onPrevious={onPrevious}
        onNext={onNext}
        label="Request pages"
      />
    )

    expect(screen.getByText(m.pagination_showing_count({ count: 25 }))).toBeInTheDocument()
    const pages = screen.getByRole('navigation', { name: 'Request pages' })
    expect(pages).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Previous/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    fireEvent.click(screen.getByRole('button', { name: /Previous/ }))
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    expect(onPrevious).not.toHaveBeenCalled()
    expect(onNext).toHaveBeenCalledOnce()
  })
})
