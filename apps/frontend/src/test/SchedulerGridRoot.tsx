import { useRef } from 'react'
import type { ReactNode } from 'react'
import { SchedulerGridScrollContext } from '@/components/scheduler/schedulerGridActions'

/** Stands in for the scheduler grid's scroll container, so isolated bars find the lanes beside them. */
export function SchedulerGridRoot({ children }: { children: ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  return (
    <div ref={scrollRef}>
      <SchedulerGridScrollContext.Provider value={scrollRef}>
        {children}
      </SchedulerGridScrollContext.Provider>
    </div>
  )
}
