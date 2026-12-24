import { useCallback, useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { DragMode } from '@/lib/gestureMath'
import { usePointerTracker } from './usePointerTracker'
import type { PointerTracker } from './usePointerTracker'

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

// Keep the click threshold in raw pixels so narrow columns do not change when a press becomes a drag.
const CLICK_THRESHOLD_PX = 4

function hasCrossedClickThreshold(start: Pointer, pointer: Pointer): boolean {
  return (
    Math.max(
      Math.abs(pointer.clientX - start.clientX),
      Math.abs(pointer.clientY - start.clientY)
    ) >= CLICK_THRESHOLD_PX
  )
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
  tracker: PointerTracker
}

function armGesture({ event, argsRef, tracker }: ArmGestureInput) {
  const mode = resolveDragMode(event.target)
  const start = { clientX: event.clientX, clientY: event.clientY }
  let dragging = false
  // Snap each endpoint independently because weekend columns may have different widths.
  const getDeltaDays = (endX: number) =>
    argsRef.current.indexAtClientX(endX) - argsRef.current.indexAtClientX(start.clientX)

  const moveDrag = (next: PointerEvent) => {
    if (!dragging) {
      if (!hasCrossedClickThreshold(start, next)) return
      dragging = true
      argsRef.current.onDragStart?.()
      if (!tracker.isTracking()) return
    }
    argsRef.current.onPreview({
      mode,
      deltaDays: getDeltaDays(next.clientX),
      deltaY: next.clientY - start.clientY,
      pointer: { clientX: next.clientX, clientY: next.clientY },
    })
  }
  // Even a press that never became a drag can own a scroll watcher that the consumer must stop.
  const cancelDrag = () => argsRef.current.onCancel?.()
  const endDrag = (next: PointerEvent) => {
    // With several buttons held, the last one released ends the pointer, and only the button that
    // started the drag may commit it.
    if (next.button !== 0) {
      cancelDrag()
      return
    }
    if (!dragging) {
      argsRef.current.onClick?.()
      return
    }
    argsRef.current.onCommit(mode, getDeltaDays(next.clientX), {
      clientX: next.clientX,
      clientY: next.clientY,
    })
  }

  tracker.track(event, {
    capture: true,
    onMove: moveDrag,
    onRelease: endDrag,
    onCancel: cancelDrag,
  })
}

/**
 * Attaches pointer drag and resize handling to a schedule gesture target.
 * Pointer-down reports whether it armed a gesture, and `isActive` follows DOM events synchronously
 * so other event handlers can check it before React renders again.
 */
export function useDragResize(args: UseDragResizeArgs) {
  const argsRef = useRef(args)
  useEffect(() => {
    argsRef.current = args
  })
  const tracker = usePointerTracker()

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>): boolean => {
      if (event.button !== 0) return false
      // Stop propagation so the lane cannot start drawing, even when a gesture already owns the bar.
      event.stopPropagation()
      if (event.pointerType === 'touch' && !event.isPrimary) return false
      if (tracker.isTracking()) return false

      armGesture({ event, argsRef, tracker })
      return true
    },
    [tracker]
  )

  return { onPointerDown, isActive: tracker.isTracking }
}
