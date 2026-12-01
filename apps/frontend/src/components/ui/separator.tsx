import { Separator as SeparatorPrimitive } from '@base-ui/react/separator'
import type { StyledProps } from './primitiveProps'

import { cn } from '@/lib/cn'

// Decorative separators omit the ARIA role so visual rules do not add unnecessary
// separators to the accessibility tree.

/** Renders a horizontal or vertical separator. */
function Separator({
  className,
  orientation = 'horizontal',
  decorative = true,
  ...props
}: StyledProps<typeof SeparatorPrimitive> & { decorative?: boolean }) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      role={decorative ? 'none' : 'separator'}
      orientation={orientation}
      aria-orientation={decorative ? undefined : orientation}
      className={cn(
        'bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px',
        className
      )}
      {...props}
    />
  )
}

export { Separator }
