import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { DragMode } from '@/lib/gestureMath'

/** Viewport coordinates reported for a pointer gesture. */
export interface Pointer {
  clientX: number
  clientY: number
}

/** Preview coordinates and snapped date shift for an active gesture. */
export interface DragResizePreviewInput {
  mode: DragMode
  deltaDays: number
  deltaY: number
  pointer: Pointer
}

/** Callbacks and coordinate mapping required to attach a drag or resize gesture. */
export interface UseDragResizeArgs {
  /** Maps a viewport x-coordinate to a day index using the current column geometry. */
  indexAtClientX: (clientX: number) => number
  /** Runs once when the pointer first crosses the drag threshold, before its first preview. */
  onDragStart?: () => void
  onPreview: (input: DragResizePreviewInput) => void
  onCommit: (mode: DragMode, deltaDays: number, pointer: Pointer) => void
  onClick?: () => void
  /** Runs when an armed or dragging pointer gesture is cancelled. */
  onCancel?: () => void
}

interface ActiveGesture {
  phase: 'armed' | 'dragging'
  mode: DragMode
  start: Pointer
  pointerId: number
  detach: () => void
}

type GestureState = { phase: 'idle' } | ActiveGesture

const IDLE_GESTURE: GestureState = { phase: 'idle' }

// Keep the click threshold in raw pixels so narrow columns do not change gesture arming.
const CLICK_THRESHOLD_PX = 4

function advanceGesture(gesture: ActiveGesture, pointer: Pointer): ActiveGesture {
  if (
    gesture.phase === 'dragging' ||
    Math.max(
      Math.abs(pointer.clientX - gesture.start.clientX),
      Math.abs(pointer.clientY - gesture.start.clientY)
    ) < CLICK_THRESHOLD_PX
  ) {
    return gesture
  }
  return { ...gesture, phase: 'dragging' }
}

function isOtherPointer(event: PointerEvent, pointerId: number): boolean {
  const eventPointerId = (event as { pointerId?: number }).pointerId
  return eventPointerId !== undefined && eventPointerId !== pointerId
}

function resolveDragMode(target: EventTarget | null): DragMode {
  const handle = target instanceof HTMLElement ? target.dataset.handle : undefined
  if (handle === 'start') return 'resize-start'
  if (handle === 'end') return 'resize-end'
  return 'move'
}

interface ArmGestureInput {
  event: React.PointerEvent<HTMLElement>
  argsRef: RefObject<UseDragResizeArgs>
  gestureRef: RefObject<GestureState>
}

function armGesture({ event, argsRef, gestureRef }: ArmGestureInput) {
  const mode = resolveDragMode(event.target)
  const captureTarget = event.currentTarget
  const pointerId = event.pointerId
  const start = { clientX: event.clientX, clientY: event.clientY }
  // Snap each endpoint independently because weekend columns may have different widths.
  const getDeltaDays = (startX: number, endX: number) =>
    argsRef.current.indexAtClientX(endX) - argsRef.current.indexAtClientX(startX)

  const moveDrag = (next: PointerEvent) => {
    const gesture = gestureRef.current
    if (gesture.phase === 'idle' || isOtherPointer(next, gesture.pointerId)) return
    const advanced = advanceGesture(gesture, next)
    if (advanced.phase === 'armed') return
    if (gesture.phase === 'armed') {
      gestureRef.current = advanced
      argsRef.current.onDragStart?.()
      if (gestureRef.current !== advanced) return
    }
    argsRef.current.onPreview({
      mode: advanced.mode,
      deltaDays: getDeltaDays(advanced.start.clientX, next.clientX),
      deltaY: next.clientY - advanced.start.clientY,
      pointer: { clientX: next.clientX, clientY: next.clientY },
    })
  }
  const endDrag = (next: PointerEvent) => {
    const gesture = gestureRef.current
    if (gesture.phase === 'idle' || isOtherPointer(next, gesture.pointerId) || next.button !== 0) {
      return
    }
    detach()
    if (gesture.phase === 'armed') {
      argsRef.current.onClick?.()
      return
    }
    argsRef.current.onCommit(gesture.mode, getDeltaDays(gesture.start.clientX, next.clientX), {
      clientX: next.clientX,
      clientY: next.clientY,
    })
  }
  // Even an armed gesture can already own a scroll watcher that the consumer needs to stop.
  const abort = () => {
    detach()
    argsRef.current.onCancel?.()
  }
  const cancelDrag = (next: PointerEvent) => {
    if (isOtherPointer(next, pointerId)) return
    abort()
  }
  const abandonOnEscape = (next: KeyboardEvent) => {
    if (next.key !== 'Escape') return
    abort()
  }
  const detach = () => {
    document.removeEventListener('pointermove', moveDrag)
    document.removeEventListener('pointerup', endDrag)
    document.removeEventListener('pointercancel', cancelDrag)
    document.removeEventListener('keydown', abandonOnEscape)
    captureTarget.removeEventListener('lostpointercapture', cancelDrag)
    if (captureTarget.hasPointerCapture(pointerId)) captureTarget.releasePointerCapture(pointerId)
    gestureRef.current = IDLE_GESTURE
  }

  captureTarget.setPointerCapture(pointerId)
  gestureRef.current = { phase: 'armed', mode, start, pointerId, detach }
  document.addEventListener('pointermove', moveDrag)
  document.addEventListener('pointerup', endDrag)
  document.addEventListener('pointercancel', cancelDrag)
  document.addEventListener('keydown', abandonOnEscape)
  captureTarget.addEventListener('lostpointercapture', cancelDrag)
}

/**
 * Attaches pointer drag and resize handling to a schedule gesture target.
 * Pointer-down reports whether it armed a gesture, and the phase reader tracks DOM events
 * synchronously so other event handlers can check it before React renders again.
 */
export function useDragResize(args: UseDragResizeArgs) {
  const argsRef = useRef(args)
  useEffect(() => {
    argsRef.current = args
  })

  const gestureRef = useRef<GestureState>(IDLE_GESTURE)
  useLayoutEffect(
    () => () => {
      const gesture = gestureRef.current
      if (gesture.phase === 'idle') return
      gesture.detach()
    },
    []
  )

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>): boolean => {
    if (event.button !== 0) return false
    // Stop propagation so the lane cannot start drawing, even when a gesture already owns the bar.
    event.stopPropagation()
    if (event.pointerType === 'touch' && !event.isPrimary) return false
    if (gestureRef.current.phase !== 'idle') return false

    armGesture({ event, argsRef, gestureRef })
    return true
  }, [])

  const getPhase = () => gestureRef.current.phase
  return { onPointerDown, getPhase }
}
