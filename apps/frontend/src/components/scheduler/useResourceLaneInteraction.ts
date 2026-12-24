import { useCallback, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { ID, ISODate } from '@capacitylens/shared/types/entities'
import { usePointerTracker } from '@/hooks/usePointerTracker'
import type { PointerTracker } from '@/hooks/usePointerTracker'
import type { ColumnGeometry } from './columnGeometry'
import type { DayState } from './schedulerModel'

const DRAW_THRESHOLD_PX = 4
interface Drawing {
  phase: 'drawing'
  a: number
  b: number
}

type DrawState = { phase: 'idle' } | Drawing

type DrawAction =
  { type: 'start'; drawing: Drawing } | { type: 'move'; end: number } | { type: 'end' }

const IDLE_DRAW: DrawState = { phase: 'idle' }

function reduceDraw(state: DrawState, action: DrawAction): DrawState {
  switch (action.type) {
    case 'start':
      return action.drawing
    case 'move':
      return state.phase === 'drawing' && state.b !== action.end
        ? { ...state, b: action.end }
        : state
    case 'end':
      return IDLE_DRAW
  }
}

interface LaneInput {
  resourceId: ID
  days: ISODate[]
  dayStates: DayState[]
  geometry: ColumnGeometry
  onDraw?: (resourceId: ID, startDate: ISODate, endDate: ISODate) => void
}
interface GestureInput {
  event: ReactPointerEvent<HTMLElement>
  laneRef: RefObject<HTMLDivElement | null>
  latestInputRef: RefObject<LaneInput>
  dispatchDraw: (action: DrawAction) => void
  tracker: PointerTracker
}

function resolveCurrentIndex(
  input: LaneInput,
  laneRef: RefObject<HTMLDivElement | null>,
  clientX: number
): number {
  const rect = laneRef.current?.getBoundingClientRect()
  return rect ? input.geometry.indexAt(clientX - rect.left) : 0
}

function finishGesture(
  input: LaneInput,
  gesture: { laneRef: RefObject<HTMLDivElement | null>; startX: number; event: PointerEvent }
) {
  const { laneRef, startX, event } = gesture
  if (!input.onDraw) return
  const startIndex = resolveCurrentIndex(input, laneRef, startX)
  if (input.dayStates[startIndex]?.creationBlocked) return
  if (Math.abs(event.clientX - startX) < DRAW_THRESHOLD_PX) {
    const day = input.days[startIndex]
    if (day) input.onDraw(input.resourceId, day, day)
    return
  }
  const end = resolveCurrentIndex(input, laneRef, event.clientX)
  const startDay = input.days[Math.min(startIndex, end)]
  const endDay = input.days[Math.max(startIndex, end)]
  if (startDay && endDay) input.onDraw(input.resourceId, startDay, endDay)
}

function beginGesture(input: GestureInput) {
  const { event, laneRef, latestInputRef, dispatchDraw, tracker } = input
  const laneInput = latestInputRef.current
  if (!laneInput.onDraw || event.button !== 0 || tracker.isTracking()) return
  const startX = event.clientX
  const startIndex = resolveCurrentIndex(laneInput, laneRef, startX)
  if (laneInput.dayStates[startIndex]?.creationBlocked) return
  dispatchDraw({ type: 'start', drawing: { phase: 'drawing', a: startIndex, b: startIndex } })
  tracker.track(event, {
    // With capture, the bookings a draw passes over would no longer show their details.
    capture: false,
    onMove: (next) => {
      const end = resolveCurrentIndex(latestInputRef.current, laneRef, next.clientX)
      dispatchDraw({ type: 'move', end })
    },
    onRelease: (next) => {
      dispatchDraw({ type: 'end' })
      // With several buttons held, the last one released ends the pointer, and only the button that
      // started the draw may commit it.
      if (next.button !== 0) return
      finishGesture(latestInputRef.current, { laneRef, startX, event: next })
    },
    onCancel: () => dispatchDraw({ type: 'end' }),
  })
}

/** Coordinates lane drawing gestures and drag state for one resource. */
export function useResourceLaneInteraction(input: LaneInput) {
  const laneRef = useRef<HTMLDivElement>(null)
  const [draw, dispatchDraw] = useReducer(reduceDraw, IDLE_DRAW)
  const [hoverDay, setHoverDay] = useState<number | null>(null)
  const tracker = usePointerTracker()
  const latestInputRef = useRef(input)
  useLayoutEffect(() => {
    latestInputRef.current = input
  }, [input])
  useLayoutEffect(() => {
    // The span indexes the previous calendar, so remove it before the new layout paints.
    if (!tracker.isTracking()) return
    tracker.stop()
    dispatchDraw({ type: 'end' })
  }, [input.days, input.geometry, input.resourceId, tracker])
  const indexAt = useCallback(
    (clientX: number) => {
      const rect = laneRef.current?.getBoundingClientRect()
      return rect ? input.geometry.indexAt(clientX - rect.left) : 0
    },
    [input.geometry]
  )
  const startDraw = (event: ReactPointerEvent<HTMLElement>) =>
    beginGesture({ event, laneRef, latestInputRef, dispatchDraw, tracker })
  const trackHoverDay = (event: ReactPointerEvent) => {
    if (!input.onDraw || event.pointerType !== 'mouse' || event.buttons !== 0) return
    const index = indexAt(event.clientX)
    if (input.dayStates[index]?.creationBlocked) {
      setHoverDay(null)
      return
    }
    setHoverDay((previous) => (previous === index ? previous : index))
  }
  const clearHoverDay = (event: ReactPointerEvent) => {
    if (input.onDraw && event.pointerType === 'mouse') setHoverDay(null)
  }
  return {
    laneRef,
    draw: draw.phase === 'drawing' ? draw : null,
    hoverDay,
    indexAt,
    onPointerDown: startDraw,
    onPointerMove: trackHoverDay,
    onPointerUpCapture: clearHoverDay,
    setHoverDay,
  }
}
