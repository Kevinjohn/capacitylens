import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { useState } from 'react'
import { m } from '@/i18n'
import { ListSearchInput, ListSearchNoMatches } from './ListSearch'
import { useListSearch } from './useListSearch'

afterEach(() => {
  vi.useRealTimers()
})

function ControlledSearch() {
  const [value, setValue] = useState('')
  return <ListSearchInput value={value} onValueChange={setValue} label="Search clients" />
}

describe('ListSearchInput', () => {
  it('offers a named clear button only while there is text, and refocuses the field', () => {
    render(<ControlledSearch />)
    const field = screen.getByRole('searchbox', { name: 'Search clients' })
    expect(screen.queryByRole('button', { name: m.list_search_clear() })).not.toBeInTheDocument()

    fireEvent.change(field, { target: { value: 'Wayne' } })
    fireEvent.click(screen.getByRole('button', { name: m.list_search_clear() }))

    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
    expect(screen.queryByRole('button', { name: m.list_search_clear() })).not.toBeInTheDocument()
  })

  it('shows no matches with its own Clear search action', () => {
    const onClear = vi.fn()
    render(<ListSearchNoMatches onClear={onClear}>No clients match “Lex”.</ListSearchNoMatches>)
    fireEvent.click(screen.getByRole('button', { name: m.list_search_clear() }))
    expect(onClear).toHaveBeenCalledOnce()
  })
})

describe('useListSearch', () => {
  it('commits the trimmed text once typing pauses and clears at once', () => {
    vi.useFakeTimers()
    const commit = vi.fn()
    const { result, rerender } = renderHook(
      ({ committed }) => useListSearch({ committed, commit, delayMs: 300 }),
      { initialProps: { committed: '' } }
    )

    act(() => result.current.setInput(' Wa'))
    act(() => {
      vi.advanceTimersByTime(200)
    })
    act(() => result.current.setInput(' Wayne '))
    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(commit).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(commit.mock.calls).toEqual([['Wayne']])

    rerender({ committed: 'Wayne' })
    act(() => result.current.clear())
    expect(result.current.input).toBe('')
    expect(commit.mock.calls).toEqual([['Wayne'], ['']])
  })

  it('searches pasted control characters as spaces, which the server would refuse', () => {
    vi.useFakeTimers()
    const commit = vi.fn()
    const { result } = renderHook(() => useListSearch({ committed: '', commit, delayMs: 300 }))

    act(() => result.current.setInput('Clark\tKent\u0000'))
    act(() => {
      vi.advanceTimersByTime(300)
    })

    expect(commit.mock.calls).toEqual([['Clark Kent']])
  })
})
