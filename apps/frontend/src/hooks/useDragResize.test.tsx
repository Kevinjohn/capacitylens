import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useDragResize } from './useDragResize'
import type { DragResizePreviewInput } from './useDragResize'
import type { DragMode } from '@/lib/gestureMath'

interface HarnessProps {
  indexAtClientX?: (clientX: number) => number
  onDragStart?: () => void
  onPreview?: (input: DragResizePreviewInput) => void
  onCommit: (
    mode: DragMode,
    deltaDays: number,
    pointer: { clientX: number; clientY: number }
  ) => void
  onClick?: () => void
  onCancel?: () => void
}

function Harness({
  indexAtClientX = (x) => Math.floor(x / 48),
  onDragStart,
  onPreview = vi.fn(),
  onCommit,
  onClick,
  onCancel,
}: HarnessProps) {
  const { onPointerDown } = useDragResize({
    indexAtClientX,
    ...(onDragStart ? { onDragStart } : {}),
    onPreview,
    onCommit,
    ...(onClick ? { onClick } : {}),
    ...(onCancel ? { onCancel } : {}),
  })
  return (
    <div data-testid="drag-target" onPointerDown={onPointerDown}>
      <span data-handle="start" data-testid="handle-start">
        start
      </span>
      <span data-handle="end" data-testid="handle-end">
        end
      </span>
      <span data-testid="body">body</span>
    </div>
  )
}

beforeEach(() => {
  // jsdom lacks pointer capture; this mock tracks captured IDs for cancellation tests.
  const capturedPointers = new WeakMap<HTMLElement, Set<number>>()
  HTMLElement.prototype.setPointerCapture = vi.fn(function (this: HTMLElement, pointerId: number) {
    const pointers = capturedPointers.get(this) ?? new Set<number>()
    pointers.add(pointerId)
    capturedPointers.set(this, pointers)
  })
  HTMLElement.prototype.hasPointerCapture = vi.fn(function (this: HTMLElement, pointerId: number) {
    return capturedPointers.get(this)?.has(pointerId) ?? false
  })
  HTMLElement.prototype.releasePointerCapture = vi.fn(function (
    this: HTMLElement,
    pointerId: number
  ) {
    capturedPointers.get(this)?.delete(pointerId)
  })
})

describe('useDragResize', () => {
  it('starts each drag once at the threshold before emitting any previews', () => {
    const onDragStart = vi.fn()
    const onPreview = vi.fn()
    render(<Harness onCommit={vi.fn()} onDragStart={onDragStart} onPreview={onPreview} />)
    const body = screen.getByTestId('body')

    fireEvent.pointerDown(body, { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(document, { clientX: 3, pointerId: 1 })
    expect(onDragStart).not.toHaveBeenCalled()
    expect(onPreview).not.toHaveBeenCalled()

    fireEvent.pointerMove(document, { clientX: 4, pointerId: 1 })
    expect(onDragStart).toHaveBeenCalledExactlyOnceWith()
    expect(onDragStart).toHaveBeenCalledBefore(onPreview)
    fireEvent.pointerMove(document, { clientX: 48, pointerId: 1 })
    fireEvent.pointerMove(document, { clientX: 1, pointerId: 1 })
    fireEvent.pointerUp(document, { clientX: 1, button: 0, pointerId: 1 })
    expect(onDragStart).toHaveBeenCalledTimes(1)
    expect(onPreview).toHaveBeenCalledTimes(3)

    fireEvent.pointerDown(body, { clientX: 0, button: 0, pointerId: 2 })
    fireEvent.pointerMove(document, { clientX: 4, pointerId: 2 })
    expect(onDragStart).toHaveBeenCalledTimes(2)
  })

  it('(a) pointerDown on the body + pointermove >4px + pointerup calls onCommit with mode "move" and deltaDays=1 for 48px', () => {
    const onCommit = vi.fn()
    const onClick = vi.fn()
    const onPreview = vi.fn()
    render(<Harness onCommit={onCommit} onClick={onClick} onPreview={onPreview} />)

    const body = screen.getByTestId('body')
    const dragTarget = screen.getByTestId('drag-target')

    fireEvent.pointerDown(body, { clientX: 0, clientY: 10, button: 0, pointerId: 1 })
    expect(dragTarget.hasPointerCapture(1)).toBe(true)

    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 3, clientY: 12, pointerId: 1, bubbles: true })
    )
    expect(onPreview).not.toHaveBeenCalled()

    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 48, clientY: 25, pointerId: 1, bubbles: true })
    )
    expect(onPreview).toHaveBeenCalledTimes(1)
    expect(onPreview).toHaveBeenCalledWith({
      mode: 'move',
      deltaDays: 1,
      deltaY: 15,
      pointer: { clientX: 48, clientY: 25 },
    })

    document.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 48, clientY: 25, pointerId: 1, bubbles: true })
    )

    expect(onCommit).toHaveBeenCalledWith('move', 1, expect.objectContaining({ clientX: 48 }))
    expect(onClick).not.toHaveBeenCalled()
    expect(dragTarget.hasPointerCapture(1)).toBe(false)
  })

  it('(b) pointerDown then pointerup with no move calls onClick', () => {
    const onCommit = vi.fn()
    const onClick = vi.fn()
    render(<Harness onCommit={onCommit} onClick={onClick} />)

    const body = screen.getByTestId('body')

    fireEvent.pointerDown(body, { clientX: 100, button: 0, pointerId: 1 })

    document.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 100, pointerId: 1, bubbles: true })
    )

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onCommit).not.toHaveBeenCalled()
  })
  it('(c) pointerDown on data-handle="end" + move + pointerup calls onCommit with mode "resize-end"', () => {
    const onCommit = vi.fn()
    const onClick = vi.fn()
    render(<Harness onCommit={onCommit} onClick={onClick} />)

    const endHandle = screen.getByTestId('handle-end')

    fireEvent.pointerDown(endHandle, { clientX: 0, button: 0, pointerId: 1 })

    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 48, pointerId: 1, bubbles: true })
    )

    document.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 48, pointerId: 1, bubbles: true })
    )

    expect(onCommit).toHaveBeenCalledWith('resize-end', 1, expect.objectContaining({ clientX: 48 }))
    expect(onClick).not.toHaveBeenCalled()
  })
  it('(d) a SUB-THRESHOLD pointercancel still calls onCancel so consumers can tear down side effects', () => {
    const onCommit = vi.fn()
    const onClick = vi.fn()
    const onCancel = vi.fn()
    render(<Harness onCommit={onCommit} onClick={onClick} onCancel={onCancel} />)

    const body = screen.getByTestId('body')
    fireEvent.pointerDown(body, { clientX: 100, button: 0, pointerId: 1 })

    document.dispatchEvent(
      new PointerEvent('pointercancel', { clientX: 101, pointerId: 1, bubbles: true })
    )

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onClick).not.toHaveBeenCalled()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('(e) an above-threshold pointercancel also calls onCancel', () => {
    const onCommit = vi.fn()
    const onCancel = vi.fn()
    render(<Harness onCommit={onCommit} onCancel={onCancel} />)

    const body = screen.getByTestId('body')
    fireEvent.pointerDown(body, { clientX: 0, button: 0, pointerId: 1 })
    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 48, pointerId: 1, bubbles: true })
    )
    document.dispatchEvent(
      new PointerEvent('pointercancel', { clientX: 48, pointerId: 1, bubbles: true })
    )

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onCommit).not.toHaveBeenCalled()
  })
  it('keeps the owner drag active when the target loses another pointer', () => {
    const onCancel = vi.fn()
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} onCancel={onCancel} />)
    const target = screen.getByTestId('drag-target')
    const body = screen.getByTestId('body')

    fireEvent.pointerDown(body, { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(document, { clientX: 48, pointerId: 1 })
    expect(target.hasPointerCapture(1)).toBe(true)

    fireEvent(target, new PointerEvent('lostpointercapture', { pointerId: 2, bubbles: true }))
    expect(onCancel).not.toHaveBeenCalled()
    expect(target.hasPointerCapture(1)).toBe(true)

    fireEvent.pointerUp(document, { clientX: 48, button: 0, pointerId: 1 })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('move', 1, { clientX: 48, clientY: 0 })
    expect(target.hasPointerCapture(1)).toBe(false)
  })

  it('cancels the drag when its owner loses pointer capture', () => {
    const onCancel = vi.fn()
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} onCancel={onCancel} />)
    const target = screen.getByTestId('drag-target')

    fireEvent.pointerDown(screen.getByTestId('body'), { clientX: 0, button: 0, pointerId: 1 })
    fireEvent.pointerMove(document, { clientX: 48, pointerId: 1 })
    fireEvent(target, new PointerEvent('lostpointercapture', { pointerId: 1, bubbles: true }))
    fireEvent.pointerUp(document, { clientX: 48, button: 0, pointerId: 1 })

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('ignores non-primary mouse buttons', () => {
    const onCommit = vi.fn()
    const onClick = vi.fn()
    render(<Harness onCommit={onCommit} onClick={onClick} />)

    const body = screen.getByTestId('body')

    fireEvent.pointerDown(body, { clientX: 0, button: 2, pointerId: 1 })
    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 96, pointerId: 1, bubbles: true })
    )
    document.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 96, pointerId: 1, bubbles: true })
    )

    expect(onCommit).not.toHaveBeenCalled()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('ignores a secondary-button release while the primary drag remains armed', () => {
    const onCommit = vi.fn()
    const onCancel = vi.fn()
    render(<Harness onCommit={onCommit} onCancel={onCancel} />)

    const body = screen.getByTestId('body')
    fireEvent.pointerDown(body, { clientX: 0, button: 0, pointerId: 1 })
    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 48, pointerId: 1, bubbles: true })
    )
    document.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 48, button: 2, pointerId: 1, bubbles: true })
    )

    expect(onCommit).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()

    document.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 96, pointerId: 1, bubbles: true })
    )
    document.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 96, button: 0, pointerId: 1, bubbles: true })
    )
    expect(onCommit).toHaveBeenCalledWith('move', 2, expect.objectContaining({ clientX: 96 }))
  })
})
