import { useCallback, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { ID, ISODate } from '@capacitylens/shared/types/entities'
import type { ColumnGeometry } from './columnGeometry'
import type { DayState } from './schedulerModel'

const DRAW_THRESHOLD_PX = 4
interface Drawing {
  phase: 'drawing'
  a: number
  b: number
  startX: number
  pointerId: number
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
  event: ReactPointerEvent
  laneRef: RefObject<HTMLDivElement | null>
  latestInputRef: RefObject<LaneInput>
  dispatchDraw: (action: DrawAction) => void
  teardownRef: RefObject<(() => void) | null>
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
  const { event, laneRef, latestInputRef, dispatchDraw, teardownRef } = input
  const laneInput = latestInputRef.current
  if (!laneInput.onDraw || event.button !== 0 || teardownRef.current) return
  const startIndex = resolveCurrentIndex(laneInput, laneRef, event.clientX)
  if (laneInput.dayStates[startIndex]?.creationBlocked) return
  const drawing: Drawing = {
    phase: 'drawing',
    a: startIndex,
    b: startIndex,
    startX: event.clientX,
    pointerId: event.pointerId,
  }
  dispatchDraw({ type: 'start', drawing })
  const isOtherPointer = (next: PointerEvent) =>
    Number.isFinite(next.pointerId) && next.pointerId !== drawing.pointerId
  const moveDraw = (next: PointerEvent) => {
    if (isOtherPointer(next)) return
    const end = resolveCurrentIndex(latestInputRef.current, laneRef, next.clientX)
    dispatchDraw({ type: 'move', end })
  }
  const detach = () => {
    document.removeEventListener('pointermove', moveDraw)
    document.removeEventListener('pointerup', endDraw)
    document.removeEventListener('pointercancel', cancelDraw)
    document.removeEventListener('keydown', cancelDrawOnEscape)
    teardownRef.current = null
  }
  const cancel = () => {
    detach()
    dispatchDraw({ type: 'end' })
  }
  const endDraw = (next: PointerEvent) => {
    if (isOtherPointer(next)) return
    cancel()
    finishGesture(latestInputRef.current, { laneRef, startX: drawing.startX, event: next })
  }
  const cancelDraw = (next: PointerEvent) => {
    if (!isOtherPointer(next)) cancel()
  }
  const cancelDrawOnEscape = (next: KeyboardEvent) => {
    if (next.key === 'Escape') cancel()
  }
  document.addEventListener('pointermove', moveDraw)
  document.addEventListener('pointerup', endDraw)
  document.addEventListener('pointercancel', cancelDraw)
  document.addEventListener('keydown', cancelDrawOnEscape)
  teardownRef.current = detach
}

/** Coordinates lane drawing gestures and drag state for one resource. */
export function useResourceLaneInteraction(input: LaneInput) {
  const laneRef = useRef<HTMLDivElement>(null)
  const [draw, dispatchDraw] = useReducer(reduceDraw, IDLE_DRAW)
  const [hoverDay, setHoverDay] = useState<number | null>(null)
  const teardownRef = useRef<(() => void) | null>(null)
  const latestInputRef = useRef(input)
  useLayoutEffect(() => {
    latestInputRef.current = input
  }, [input])
  useLayoutEffect(() => {
    // The span indexes the previous calendar, so remove it before the new layout paints.
    if (!teardownRef.current) return
    teardownRef.current()
    dispatchDraw({ type: 'end' })
  }, [input.days, input.geometry, input.resourceId])
  useLayoutEffect(() => () => teardownRef.current?.(), [])
  const indexAt = useCallback(
    (clientX: number) => {
      const rect = laneRef.current?.getBoundingClientRect()
      return rect ? input.geometry.indexAt(clientX - rect.left) : 0
    },
    [input.geometry]
  )
  const startDraw = (event: ReactPointerEvent) =>
    beginGesture({ event, laneRef, latestInputRef, dispatchDraw, teardownRef })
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
