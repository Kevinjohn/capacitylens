import { useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { SearchIcon, XIcon } from 'lucide-react'
import { m } from '@/i18n'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LIST_SEARCH_MAX_LENGTH } from './useListSearch'

/**
 * Shows a single-line list search: a search icon, the text and, while there is text, a clear
 * button that empties the field and returns focus to it.
 */
export function ListSearchInput({
  value,
  onValueChange,
  label,
  placeholder,
  className,
  inputRef: givenInputRef,
}: {
  value: string
  onValueChange(value: string): void
  /** The field's accessible name. */
  label: string
  placeholder?: string
  className?: string
  /** The field, for a caller that returns focus to it, as after *Clear search*. */
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  const ownInputRef = useRef<HTMLInputElement>(null)
  const inputRef = givenInputRef ?? ownInputRef
  return (
    <div className={cn('relative w-full max-w-xs', className)}>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        type="search"
        value={value}
        maxLength={LIST_SEARCH_MAX_LENGTH}
        aria-label={label}
        placeholder={placeholder}
        onChange={(event) => onValueChange(event.target.value)}
        className="h-8 pr-8 pl-8 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {value !== '' && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={m.list_search_clear()}
          title={m.list_search_clear()}
          className="absolute top-1/2 right-1.5 -translate-y-1/2"
          onClick={() => {
            onValueChange('')
            inputRef.current?.focus()
          }}
        >
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

/**
 * Shows that a search matched nothing, with a *Clear search* action. Keep it apart from a list's
 * empty state, which offers to create the first row instead. The action disappears once the search
 * clears, so `onClear` should return focus to the search field.
 */
export function ListSearchNoMatches({
  children,
  onClear,
}: {
  children: ReactNode
  onClear(): void
}) {
  return (
    <div
      data-testid="list-search-no-matches"
      className="flex flex-col items-start gap-2 py-2 text-sm text-muted-foreground"
    >
      <p>{children}</p>
      <Button type="button" variant="outline" size="sm" onClick={onClear}>
        {m.list_search_clear()}
      </Button>
    </div>
  )
}
