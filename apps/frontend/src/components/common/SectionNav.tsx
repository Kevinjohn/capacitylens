import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'

/** Switches the records shown in a directory while keeping the current page open. */
export function SectionNav<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          size="sm"
          variant="ghost"
          aria-pressed={option.value === value}
          className={cn(
            'text-muted-foreground',
            option.value === value &&
              'bg-brand-soft text-brand-soft-ink hover:bg-brand-soft hover:text-brand-soft-ink dark:hover:bg-brand-soft'
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
