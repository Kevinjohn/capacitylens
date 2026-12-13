import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

type SectionNavProps<T extends string> = {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
} & ({ onChange: (value: T) => void; search?: never } | { onChange?: never; search: string })

/** Uses the same section strip for URL destinations and local view changes. */
export function SectionNav<T extends string>({
  label,
  value,
  options,
  onChange,
  search,
}: SectionNavProps<T>) {
  const Container = onChange ? 'div' : 'nav'
  return (
    <Container
      role={onChange ? 'group' : undefined}
      aria-label={label}
      data-slot="section-nav"
      className={cn(
        'grid min-w-0 grid-cols-2 gap-1 border-b sm:flex sm:flex-wrap',
        options.length === 3 && 'grid-cols-3',
        options.length === 3 &&
          options[0]?.value === '' &&
          'grid-cols-[minmax(2.75rem,auto)_1fr_1fr]',
        options.length > 3 && options.length % 2 === 1 && '[&>:first-child]:col-span-2'
      )}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Button
            key={option.value}
            size="sm"
            variant="ghost"
            className={cn(
              'h-auto min-h-10 min-w-11 max-w-full shrink rounded-none rounded-t-md border-b-[3px] border-transparent px-1 py-2 text-center whitespace-normal wrap-anywhere sm:px-3 text-muted-foreground enabled:active:scale-100',
              selected &&
                'border-brand bg-brand-soft font-semibold text-brand-soft-ink hover:bg-brand-soft hover:text-brand-soft-ink dark:hover:bg-brand-soft'
            )}
            {...(onChange
              ? {
                  'type': 'button' as const,
                  'aria-pressed': selected,
                  'onClick': () => onChange(option.value),
                }
              : {
                  render: (
                    <Link
                      to={{ search, hash: option.value ? `#${option.value}` : '' }}
                      preventScrollReset
                      aria-current={selected ? 'location' : undefined}
                    />
                  ),
                })}
          >
            {option.label}
          </Button>
        )
      })}
    </Container>
  )
}
