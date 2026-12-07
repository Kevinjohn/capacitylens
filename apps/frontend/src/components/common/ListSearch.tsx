import { useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { SearchIcon, XIcon } from 'lucide-react'
import { m } from '@/i18n'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group'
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
    <InputGroup className={cn('max-w-xs', className)}>
      <InputGroupInput
        ref={inputRef}
        type="search"
        value={value}
        maxLength={LIST_SEARCH_MAX_LENGTH}
        aria-label={label}
        placeholder={placeholder}
        onChange={(event) => onValueChange(event.target.value)}
        className="[&::-webkit-search-cancel-button]:appearance-none"
      />
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      {value !== '' && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={m.list_search_clear()}
            title={m.list_search_clear()}
            onClick={() => {
              onValueChange('')
              inputRef.current?.focus()
            }}
          >
            <XIcon aria-hidden="true" />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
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
    <Empty data-testid="list-search-no-matches" className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{children}</EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          {m.list_search_clear()}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
