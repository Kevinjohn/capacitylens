import * as React from 'react'
import type { VariantProps } from 'class-variance-authority'
import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group'
import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'
import type { StyledProps } from './primitiveProps'

import { cn } from '@/lib/cn'
import { toggleVariants } from '@/components/ui/toggle'

// Local shadcn deviation: omit the registry's connected-item geometry because SegmentedControl
// owns those borders, radii, and focus seams; keep only shared variant/size context and neutral
// item width/padding defaults in this source-owned primitive.
const ToggleGroupContext = React.createContext<VariantProps<typeof toggleVariants>>({
  size: 'default',
  variant: 'default',
})

/** Groups related toggle controls. */
function ToggleGroup({
  className,
  variant,
  size,
  children,
  ...props
}: StyledProps<typeof ToggleGroupPrimitive> & VariantProps<typeof toggleVariants>) {
  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      className={cn('group/toggle-group flex w-fit items-center rounded-md', className)}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive>
  )
}

/** Renders one selectable toggle in a group. */
function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: StyledProps<typeof TogglePrimitive> & VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      data-variant={context.variant ?? variant}
      data-size={context.size ?? size}
      className={cn(
        toggleVariants({
          variant: context.variant ?? variant,
          size: context.size ?? size,
        }),
        'w-auto min-w-0 shrink-0 px-3',
        className
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  )
}

export { ToggleGroup, ToggleGroupItem }
