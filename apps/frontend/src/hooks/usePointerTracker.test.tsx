import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { usePointerTracker } from './usePointerTracker'

const steps = { onMove: vi.fn(), onRelease: vi.fn(), onCancel: vi.fn() }

function Pad({ capture }: { capture: boolean }) {
  const tracker = usePointerTracker()
  return (
    <div data-testid="pad" onPointerDown={(event) => tracker.track(event, { capture, ...steps })} />
  )
}

function pressPad({ capture }: { capture: boolean }) {
  render(<Pad capture={capture} />)
  const pad = screen.getByTestId('pad')
  fireEvent.pointerDown(pad, { pointerId: 1 })
  return pad
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('usePointerTracker', () => {
  it('cancels when a captured pointer is lost, and releases the capture on Escape', () => {
    const pad = pressPad({ capture: true })
    expect(pad.hasPointerCapture(1)).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(steps.onCancel).toHaveBeenCalledTimes(1)
    expect(pad.hasPointerCapture(1)).toBe(false)

    fireEvent.pointerDown(pad, { pointerId: 1 })
    fireEvent.lostPointerCapture(pad, { pointerId: 1 })
    expect(steps.onCancel).toHaveBeenCalledTimes(2)
  })

  it('leaves the pointer uncaptured when the gesture asks for that', () => {
    const pad = pressPad({ capture: false })
    expect(pad.hasPointerCapture(1)).toBe(false)
  })

  it('ignores every step of another pointer and stops after its own release', () => {
    pressPad({ capture: true })
    fireEvent.pointerMove(document, { pointerId: 2 })
    fireEvent.pointerUp(document, { pointerId: 2 })
    fireEvent.pointerCancel(document, { pointerId: 2 })
    expect(steps.onMove).not.toHaveBeenCalled()
    expect(steps.onRelease).not.toHaveBeenCalled()
    expect(steps.onCancel).not.toHaveBeenCalled()

    fireEvent.pointerMove(document, { pointerId: 1 })
    fireEvent.pointerUp(document, { pointerId: 1 })
    fireEvent.pointerMove(document, { pointerId: 1 })
    expect(steps.onMove).toHaveBeenCalledTimes(1)
    expect(steps.onRelease).toHaveBeenCalledTimes(1)
  })
})
