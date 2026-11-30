import { useStore } from './useStore'
import { resolveDateStyle } from './selectors'
import type { DateStyle } from '@capacitylens/shared/types/entities'

/** Subscribes to the company date style, which every styled `lib/dateDisplay` formatter takes. */
export function useDateStyle(): DateStyle {
  return useStore((state) => resolveDateStyle(state.data, state.activeCompanyId))
}
