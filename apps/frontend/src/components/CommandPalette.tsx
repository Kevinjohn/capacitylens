import { useId, useMemo, useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useStore } from '@/store/useStore'
import { hasExternalResourcesEnabled, hasPlaceholdersEnabled } from '@/store/selectors'
import { useActiveScopedData } from '@/store/useScopedData'
import { m, useLocale } from '@/i18n'
import { Command, CommandInput, CommandList, CommandGroup, CommandItem } from './ui/command'
import { cn } from '@/lib/cn'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'
import { buildPaletteItems } from './buildPaletteItems'
import type { PaletteItem } from './buildPaletteItems'
import { useVisibleRoutes } from './useVisibleRoutes'
import { FieldError } from '@/components/ui/field'
import { MAX_LOCAL_QUERY_CODE_UNITS, rejectOverlongQueryPaste } from '@/lib/localQueryInput'

function groupPaletteItems(items: PaletteItem[]) {
  const sections: { title: string; items: PaletteItem[] }[] = []
  for (const item of items) {
    let section = sections.find((candidate) => candidate.title === item.section)
    if (!section) {
      section = { title: item.section, items: [] }
      sections.push(section)
    }
    section.items.push(item)
  }
  return sections
}

function usePaletteItems(query: string, onClose: () => void) {
  const navigate = useNavigate()
  const goToToday = useStore((state) => state.goToToday)
  const goToDate = useStore((state) => state.goToDate)
  const jumpToResource = useStore((state) => state.jumpToResource)
  const setFilters = useStore((state) => state.setFilters)
  const data = useActiveScopedData()
  const placeholdersEnabled = useStore((state) =>
    hasPlaceholdersEnabled(state.data, state.activeCompanyId)
  )
  const externalEnabled = useStore((state) =>
    hasExternalResourcesEnabled(state.data, state.activeCompanyId)
  )
  const routes = useVisibleRoutes()
  const activeLocale = useLocale()
  return useMemo(() => {
    void activeLocale
    return buildPaletteItems({
      query,
      data,
      routes,
      placeholdersEnabled,
      externalEnabled,
      navigate,
      goToToday,
      goToDate,
      jumpToResource,
      setFilters,
      onClose,
    })
  }, [
    activeLocale,
    query,
    data,
    routes,
    placeholdersEnabled,
    externalEnabled,
    navigate,
    goToToday,
    goToDate,
    jumpToResource,
    setFilters,
    onClose,
  ])
}

function PaletteResults({
  items,
  sections,
  activeValue,
  listId,
  optionId,
  onActivate,
  query,
}: {
  items: PaletteItem[]
  sections: { title: string; items: PaletteItem[] }[]
  activeValue: string
  listId: string
  optionId: (id: string) => string
  onActivate: (id: string) => void
  query: string
}) {
  const activeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeValue])

  return (
    <CommandList id={listId} aria-label={m.palette_results_label()}>
      {items.length === 0 && (
        <div className="px-4 py-6 text-center text-sm text-faint">
          {m.palette_no_results({ query })}
        </div>
      )}
      {sections.map((section) => (
        <CommandGroup key={section.title} heading={section.title}>
          {section.items.map((item) => (
            <CommandItem
              key={item.id}
              id={optionId(item.id)}
              ref={item.id === activeValue ? activeRef : undefined}
              aria-selected={item.id === activeValue}
              onPointerMove={() => onActivate(item.id)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => item.onSelect()}
              data-testid="command-palette-option"
            >
              <span className="flex-1 truncate">{item.label}</span>
              {item.sublabel && (
                <span
                  className={cn(
                    'shrink-0 truncate text-xs',
                    item.id === activeValue ? 'text-muted-foreground' : 'text-faint'
                  )}
                >
                  {item.sublabel}
                </span>
              )}
            </CommandItem>
          ))}
        </CommandGroup>
      ))}
    </CommandList>
  )
}

/** Renders the command palette and manages its active result and search state. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  // Per-company view pref (default off): when off, placeholders are not offered as jump targets.
  // Per-company view pref (default off): when off, external parties are not offered as
  // jump targets, their schedule row is hidden, so jumping to it would scroll to nothing.
  // Active Internal projects remain searchable. Internal activities open the management list.

  const [query, setQuery] = useState('')
  const [queryTooLong, setQueryTooLong] = useState(false)
  const queryErrorId = useId()
  const [activeValue, setActiveValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const optionId = (id: string) => `${listId}-${id}`
  const items = usePaletteItems(query, onClose)
  const activeItem = items.find((item) => item.id === activeValue) ?? items[0]

  function navigateResults(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      activeItem?.onSelect()
      return
    }
    const down = event.key === 'ArrowDown' || (event.ctrlKey && ['n', 'j'].includes(event.key))
    const up = event.key === 'ArrowUp' || (event.ctrlKey && ['p', 'k'].includes(event.key))
    if (!down && !up && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    // Ctrl+K also belongs to the shell's palette toggle, which must receive the event.
    if (!(event.ctrlKey && event.key === 'k')) event.stopPropagation()
    const index = items.findIndex((item) => item.id === activeItem?.id)
    let next = index + (down ? 1 : -1)
    if (event.key === 'Home' || (up && event.metaKey)) next = 0
    else if (event.key === 'End' || (down && event.metaKey)) next = items.length - 1
    else if (event.altKey) {
      const sections = groupPaletteItems(items)
      const sectionIndex = sections.findIndex((section) => section.title === activeItem?.section)
      const firstInSection = sections[sectionIndex + (down ? 1 : -1)]?.items[0]
      if (firstInSection) next = items.findIndex((item) => item.id === firstInSection.id)
    }
    setActiveValue(items[Math.max(0, Math.min(items.length - 1, next))]?.id ?? '')
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        data-testid="command-palette"
        overlayProps={{
          'data-testid': 'command-palette-overlay',
          'onMouseDown': (event) => {
            event.preventDefault()
            onClose()
          },
        }}
        initialFocus={inputRef}
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-[15svh] max-h-[60dvh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">{m.palette_dialog_label()}</DialogTitle>
        <Command>
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <svg
              className="size-4 shrink-0 text-faint"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="6.5" cy="6.5" r="4.5" stroke="currentColor" strokeWidth="1.5" />
              <path
                d="M10.5 10.5L14 14"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <div className="flex min-w-0 flex-1 flex-col">
              <CommandInput
                maxLength={MAX_LOCAL_QUERY_CODE_UNITS}
                ref={inputRef}
                aria-controls={listId}
                aria-activedescendant={activeItem ? optionId(activeItem.id) : undefined}
                onKeyDown={navigateResults}
                aria-label={m.palette_search_aria()}
                placeholder={m.palette_search_placeholder()}
                value={query}
                onChange={(event) => {
                  const value = event.target.value
                  setQuery(value)
                  setActiveValue('')
                  if (value.length <= MAX_LOCAL_QUERY_CODE_UNITS) setQueryTooLong(false)
                }}
                onPaste={(event) => {
                  setQueryTooLong(rejectOverlongQueryPaste(event))
                }}
                aria-invalid={queryTooLong || undefined}
                aria-describedby={queryTooLong ? queryErrorId : undefined}
                data-testid="command-palette-input"
              />
              {queryTooLong && (
                <FieldError id={queryErrorId}>{m.validation_text_too_long()}</FieldError>
              )}
            </div>
            <kbd className="hidden rounded border px-1.5 py-0.5 text-xs text-faint sm:block">
              {m.palette_esc()}
            </kbd>
          </div>

          <PaletteResults
            items={items}
            sections={groupPaletteItems(items)}
            activeValue={activeItem?.id ?? ''}
            listId={listId}
            optionId={optionId}
            onActivate={setActiveValue}
            query={query}
          />
        </Command>
      </DialogContent>
    </Dialog>
  )
}
