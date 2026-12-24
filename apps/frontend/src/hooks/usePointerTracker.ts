import { useLayoutEffect, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

/** What a gesture does at each step of the pointer it follows. */
export interface PointerGestureSteps {
  /** Whether the pressed element captures the pointer; losing that capture then cancels the gesture. */
  capture: boolean
  onMove: (event: PointerEvent) => void
  /** Runs after tracking has stopped, whichever button was released. */
  onRelease: (event: PointerEvent) => void
  /** Runs after tracking has stopped because of Escape, a cancelled pointer or lost capture. */
  onCancel: () => void
}

function createPointerTracker() {
  let stopTracking: (() => void) | null = null

  const track = (event: ReactPointerEvent<HTMLElement>, steps: PointerGestureSteps) => {
    const { currentTarget: element, pointerId } = event
    const move = (next: PointerEvent) => {
      if (next.pointerId === pointerId) steps.onMove(next)
    }
    const release = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return
      stop()
      steps.onRelease(next)
    }
    const cancel = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return
      stop()
      steps.onCancel()
    }
    const cancelOnEscape = (next: KeyboardEvent) => {
      if (next.key !== 'Escape') return
      stop()
      steps.onCancel()
    }

    if (steps.capture) {
      element.setPointerCapture(pointerId)
      element.addEventListener('lostpointercapture', cancel)
    }
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerup', release)
    document.addEventListener('pointercancel', cancel)
    document.addEventListener('keydown', cancelOnEscape)
    stopTracking = () => {
      stopTracking = null
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', release)
      document.removeEventListener('pointercancel', cancel)
      document.removeEventListener('keydown', cancelOnEscape)
      if (!steps.capture) return
      element.removeEventListener('lostpointercapture', cancel)
      if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId)
    }
  }
  const stop = () => stopTracking?.()

  return { track, stop, isTracking: () => stopTracking !== null }
}

/** Follows one pointer from press to release or cancel. */
export type PointerTracker = ReturnType<typeof createPointerTracker>

/**
 * Provides a pointer tracker that stops when its component unmounts.
 * Start one gesture at a time: check `isTracking` before calling `track`. `stop` ends tracking
 * without running a step, so its caller clears its own preview.
 */
export function usePointerTracker(): PointerTracker {
  const [tracker] = useState(createPointerTracker)
  useLayoutEffect(() => tracker.stop, [tracker])
  return tracker
}
