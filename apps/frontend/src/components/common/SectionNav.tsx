import type { ReactNode } from 'react'
import { Tabs } from '@base-ui/react/tabs'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

type SectionProps<T extends string> = {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  children: ReactNode
}

type LocalTabs<T extends string> = SectionProps<T> & { onChange: (value: T) => void }

export function SectionNav<T extends string>(
  props: LocalTabs<T> | (SectionProps<T> & { search: string })
) {
  return 'search' in props ? <LinkedTabs {...props} /> : <SectionTabs {...props} />
}

function LinkedTabs<T extends string>({ search, ...props }: SectionProps<T> & { search: string }) {
  const navigate = useNavigate()
  return (
    <SectionTabs
      {...props}
      onChange={(id) => {
        void navigate({ search, hash: id ? `#${id}` : '' }, { preventScrollReset: true })
      }}
    />
  )
}

function SectionTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  children,
}: LocalTabs<T>) {
  const showTabs = options.length > 1
  return (
    <Tabs.Root
      value={value}
      onValueChange={(next) => {
        const match = options.find((option) => option.value === next)
        if (match) onChange(match.value)
      }}
    >
      {showTabs && (
        <Tabs.List
          aria-label={label}
          data-slot="section-nav"
          className={cn(
            'mb-5 grid min-w-0 grid-cols-2 gap-1 border-b sm:flex sm:flex-wrap',
            options.length === 3 && 'grid-cols-3',
            options.length === 3 &&
              options[0]?.value === '' &&
              'grid-cols-[minmax(2.75rem,auto)_1fr_1fr]',
            options.length > 3 && options.length % 2 === 1 && '[&>:first-child]:col-span-2'
          )}
        >
          {options.map((option) => (
            <Tabs.Tab
              key={option.value}
              value={option.value}
              render={<Button size="sm" variant="ghost" />}
              className={cn(
                'h-auto min-h-10 min-w-11 max-w-full shrink rounded-none rounded-t-md border-b-[3px] border-transparent px-1 py-2 text-center whitespace-normal wrap-anywhere sm:px-3 text-muted-foreground enabled:active:scale-100',
                option.value === value &&
                  'border-brand bg-brand-soft font-semibold text-brand-soft-ink hover:bg-brand-soft hover:text-brand-soft-ink dark:hover:bg-brand-soft'
              )}
            >
              {option.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      )}
      {/* One shared panel keeps list state intact across selection and availability changes. */}
      <Tabs.Panel value={value} {...(!showTabs && { role: 'presentation', tabIndex: -1 })}>
        {children}
      </Tabs.Panel>
    </Tabs.Root>
  )
}
