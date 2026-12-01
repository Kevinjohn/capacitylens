import type { StyledProps } from './primitiveProps'
import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'

import { cn } from '@/lib/cn'

// Local shadcn deviation: tooltips use elevated surface and ink tokens so supplementary content follows the app theme. Triggers retain their own accessible names.

/** Provides the shared delay configuration for descendant tooltip roots. */
function TooltipProvider({ delay = 0, ...props }: StyledProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delay={delay} {...props} />
}

/** Creates a self-contained tooltip with its own provider. */
function Tooltip({ ...props }: StyledProps<typeof TooltipPrimitive.Root>) {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root data-slot="tooltip" {...props} />
    </TooltipProvider>
  )
}

/** Creates a root for tooltips that share an ancestor provider.
 * Must be rendered inside a `TooltipProvider`.
 */
function TooltipRoot({ ...props }: StyledProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

/** Associates an element with its tooltip content. */
function TooltipTrigger({ ...props }: StyledProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

/** Renders tooltip content in a portal using the elevated surface tokens. */
function TooltipContent({
  className,
  sideOffset = 4,
  side = 'top',
  align = 'center',
  // Simple tooltips use an arrow; the scheduler allocation popover uses a card without one.
  showArrow = true,
  layer = 'tooltip',
  children,
  ...props
}: StyledProps<typeof TooltipPrimitive.Popup> & {
  showArrow?: boolean
  layer?: 'tooltip' | 'popover'
} & Pick<TooltipPrimitive.Positioner.Props, 'side' | 'align' | 'sideOffset'>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={0}
        className={layer === 'popover' ? 'z-(--z-index-popover)' : 'z-(--z-index-tooltip)'}
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          role="tooltip"
          className={cn(
            'bg-elevated text-ink ring-1 ring-line shadow-pop z-(--z-index-tooltip) w-fit origin-(--transform-origin) rounded-md px-2 py-1 text-xs font-medium text-balance',
            className
          )}
          {...props}
        >
          {children}
          {showArrow && (
            <TooltipPrimitive.Arrow
              data-slot="tooltip-arrow"
              className="z-(--z-index-tooltip) size-2.5 rotate-45 rounded-[2px] bg-elevated fill-elevated data-[side=top]:bottom-0 data-[side=top]:translate-y-1/2 data-[side=bottom]:top-0 data-[side=bottom]:-translate-y-1/2 data-[side=left]:right-0 data-[side=left]:translate-x-1/2 data-[side=right]:left-0 data-[side=right]:-translate-x-1/2"
            />
          )}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipRoot, TooltipTrigger, TooltipContent, TooltipProvider }
