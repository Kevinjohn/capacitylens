import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'
import { Radio as RadioPrimitive } from '@base-ui/react/radio'
import { cn } from '@/lib/cn'
import type { StyledProps } from './primitiveProps'

/** Groups mutually exclusive segmented choices with native radio keyboard semantics. */
function RadioGroup({
  className,
  ...props
}: Omit<RadioGroupPrimitive.Props<string>, 'className'> & { className?: string }) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      className={cn('flex w-fit items-center rounded-md', className)}
      {...props}
    />
  )
}

/** Renders a button-shaped radio choice without allowing the selection to be cleared. */
function RadioGroupItem({ className, ...props }: StyledProps<typeof RadioPrimitive.Root>) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      nativeButton
      render={<button type="button" />}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap transition-[color,box-shadow] outline-none enabled:active:scale-95 hover:bg-muted hover:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}

export { RadioGroup, RadioGroupItem }
