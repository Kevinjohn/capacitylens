import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { Select as SelectPrimitive } from '@base-ui/react/select'
import { CSPProvider } from '@base-ui/react/csp-provider'
import type { StyledProps } from './primitiveProps'

import { cn } from '@/lib/cn'

/** Imperative actions supported by the native select root. */
export type SelectActions = SelectPrimitive.Root.Actions

/** Provides the root state for a select control. */
function Select({ ...props }: SelectPrimitive.Root.Props<string>) {
  return (
    <CSPProvider disableStyleElements>
      <SelectPrimitive.Root data-slot="select" {...props} />
    </CSPProvider>
  )
}

/** Groups related select options. */
function SelectGroup({ ...props }: StyledProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />
}

/** Renders the selected value or placeholder. */
function SelectValue({ ...props }: StyledProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

/** Opens the select option list. */
function SelectTrigger({
  className,
  size = 'default',
  children,
  ...props
}: StyledProps<typeof SelectPrimitive.Trigger> & {
  size?: 'sm' | 'default'
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        // Local shadcn deviation: semantic fill variables preserve ordinary light/dark treatments
        // while allowing chrome bands and explicit caller utilities to compose through the cascade.
        "flex w-fit items-center justify-between gap-2 rounded-md border border-input bg-(--input-background) px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none hover:bg-(--input-hover-background) focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[placeholder]:text-muted-foreground data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon>
        <ChevronDownIcon className="size-4 opacity-50" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

/** Renders the select option list. */
function SelectContent({
  className,
  children,
  alignItemWithTrigger = true,
  align = 'center',
  side = 'bottom',
  sideOffset = 4,
  ...props
}: StyledProps<typeof SelectPrimitive.Popup> &
  Pick<
    SelectPrimitive.Positioner.Props,
    'alignItemWithTrigger' | 'align' | 'side' | 'sideOffset'
  >) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        alignItemWithTrigger={alignItemWithTrigger}
        align={align}
        side={side}
        sideOffset={sideOffset}
        className="z-(--z-index-popover)"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            'relative max-h-(--available-height) min-w-[max(8rem,var(--anchor-width))] origin-(--transform-origin) overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[closed]:animate-out data-[closed]:fade-out-0 data-[closed]:zoom-out-95 data-[open]:animate-in data-[open]:fade-in-0 data-[open]:zoom-in-95',
            className
          )}
          {...props}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.List className="max-h-(--available-height) overflow-y-auto p-1">
            {children}
          </SelectPrimitive.List>
          <SelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

// CapacityLens uses labelled option groups for mixed-domain product selects so the
// grouping remains available to assistive technology instead of relying on visual separators.
/** Renders a label for a select option group. */
function SelectLabel({ className, ...props }: StyledProps<typeof SelectPrimitive.GroupLabel>) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn('px-2 py-1.5 text-xs text-muted-foreground', className)}
      {...props}
    />
  )
}

// CapacityLens additions over the registry primitive: `data-value` is the stable value-level hook
// used by e2e/browserTestKit.ts (visible labels are localized). Item values remain raw domain values.
// The indicator slot keeps component anatomy inspectable. Preserve both on a shadcn Select refresh.
/** Renders a selectable option. */
function SelectItem({
  className,
  children,
  value,
  ...props
}: Omit<StyledProps<typeof SelectPrimitive.Item>, 'value'> & { value: string }) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      data-value={value}
      value={value}
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className
      )}
      {...props}
    >
      <span
        data-slot="select-item-indicator"
        className="absolute right-2 flex size-3.5 items-center justify-center"
      >
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
}

/** Separates select option groups. */
function SelectSeparator({ className, ...props }: StyledProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      aria-hidden="true"
      className={cn('pointer-events-none -mx-1 my-1 h-px bg-border', className)}
      {...props}
    />
  )
}

/** Scrolls the select option list upward. */
function SelectScrollUpButton({
  className,
  ...props
}: StyledProps<typeof SelectPrimitive.ScrollUpArrow>) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn('flex cursor-default items-center justify-center py-1', className)}
      {...props}
    >
      <ChevronUpIcon className="size-4" />
    </SelectPrimitive.ScrollUpArrow>
  )
}

/** Scrolls the select option list downward. */
function SelectScrollDownButton({
  className,
  ...props
}: StyledProps<typeof SelectPrimitive.ScrollDownArrow>) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn('flex cursor-default items-center justify-center py-1', className)}
      {...props}
    >
      <ChevronDownIcon className="size-4" />
    </SelectPrimitive.ScrollDownArrow>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
