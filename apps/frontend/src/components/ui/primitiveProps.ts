import type { ComponentProps, ElementType } from 'react'

/** Source-owned visual wrappers accept static utility classes. */
export type StyledProps<Component extends ElementType> = Omit<
  ComponentProps<Component>,
  'className'
> & {
  className?: string | undefined
}
