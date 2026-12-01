import type { StyledProps } from './primitiveProps'
import { Switch as SwitchPrimitive } from '@base-ui/react/switch'

import { cn } from '@/lib/cn'

// CapacityLens deliberately enlarges both shadcn switch sizes for a clearer pointer/touch target.
// Track padding plus fixed thumb travel keep the 5/3-unit thumbs inset at either end; preserve this
// geometry when reviewing a registry refresh rather than accepting the smaller upstream defaults.
/** Renders a controlled or uncontrolled switch. */
function Switch({
  className,
  size = 'default',
  ...props
}: StyledProps<typeof SwitchPrimitive.Root> & {
  size?: 'sm' | 'default'
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      nativeButton
      render={<button type="button" />}
      data-size={size}
      className={cn(
        'peer group/switch inline-flex shrink-0 items-center rounded-full border border-transparent shadow-xs transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[size=default]:h-6 data-[size=default]:w-10 data-[size=default]:p-0.5 data-[size=sm]:h-4 data-[size=sm]:w-7 data-[size=sm]:p-px data-[checked]:bg-primary data-[unchecked]:bg-switch-track',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'pointer-events-none block rounded-full bg-switch-thumb ring-0 transition-transform group-data-[size=default]/switch:size-5 group-data-[size=default]/switch:data-[checked]:translate-x-4 group-data-[size=sm]/switch:size-3 group-data-[size=sm]/switch:data-[checked]:translate-x-3 data-[unchecked]:translate-x-0'
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
