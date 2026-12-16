import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useSchedulerViewport } from './useSchedulerViewport'
import { useStore } from '@/store/useStore'

let viewportWidth = 1200
let notifyViewportResize: (() => void) | null = null

class ControlledResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    notifyViewportResize = () => callback([], this as unknown as ResizeObserver)
  }

  observe() {}
  disconnect() {}
}

// All scroll-derived date reads share the rounded column inverse so fractional near-boundary positions do not select the preceding date.

// Attach the viewport hook to a real scrollable test node with explicit dimensions because renderHook alone cannot supply browser layout.
function Harness({
  minimiseWeekends = false,
  weekSnapEnabled = false,
  calendarWeekStartsOn = 1,
}: {
  minimiseWeekends?: boolean
  weekSnapEnabled?: boolean | 'default'
  calendarWeekStartsOn?: 0 | 1
}) {
  const ui = useStore((s) => s.ui)
  const { scrollRef, leftEdgeIdx, onScroll, visibleStartDate, geom } = useSchedulerViewport({
    ui,
    minimiseWeekends,
    ...(weekSnapEnabled === 'default' ? {} : { weekSnapEnabled }),
    calendarWeekStartsOn,
  })
  return (
    <div ref={scrollRef} data-testid="scroll" onScroll={onScroll} style={{ overflow: 'auto' }}>
      <div data-testid="left-edge-idx">{leftEdgeIdx}</div>
      <div data-testid="visible-start">{visibleStartDate()}</div>
      <div data-testid="focus-x">{geom.getDateX(ui.focusDate)}</div>
      <div data-testid="anchor-x">{geom.getDateX('2026-07-21')}</div>
      <div data-testid="total-width">{geom.totalWidth}</div>
      <div data-testid="boundary-2">{geom.x(2)}</div>
      <div data-testid="boundary-3">{geom.x(3)}</div>
    </div>
  )
}

function setupViewport() {
  viewportWidth = 1200
  notifyViewportResize = null
  vi.stubGlobal('ResizeObserver', ControlledResizeObserver)
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => viewportWidth,
  })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 600,
  })
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0)
    return 1
  })
  useStore.setState((state) => ({
    ui: {
      ...state.ui,
      originDate: '2026-06-01',
      focusDate: '2026-06-01',
      zoom: 1,
      rangeDays: 120,
      collapsedGroups: [],
    },
    draggingAllocationId: null,
  }))
}

function teardownViewport() {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  notifyViewportResize = null
  delete (HTMLElement.prototype as unknown as { clientWidth?: number }).clientWidth
  delete (HTMLElement.prototype as unknown as { clientHeight?: number }).clientHeight
}

describe('useSchedulerViewport — HiDPI sub-pixel scrollLeft rounding', () => {
  beforeEach(setupViewport)
  afterEach(teardownViewport)

  it('onScroll resolves a scrollLeft fractionally below a column boundary to that column, not the previous one', () => {
    render(<Harness />)
    const grid = screen.getByTestId('scroll')
    const boundary = Number(screen.getByTestId('boundary-2').textContent)

    act(() => {
      grid.scrollLeft = boundary - 0.4
      grid.dispatchEvent(new Event('scroll'))
    })

    // Without rounding, indexAt's strict floor would resolve boundary - 0.4 to index 1
    // (2026-06-02): the previous column. Rounded first, it lands on the boundary column.
    expect(screen.getByTestId('left-edge-idx').textContent).toBe('2')
    expect(screen.getByTestId('visible-start').textContent).toBe('2026-06-03')
    expect(grid.style.getPropertyValue('--sched-scroll-left')).toBe(`${boundary - 0.4}px`)
  })

  it('onScroll still resolves an exact boundary scrollLeft to that column (rounding is a no-op there)', () => {
    render(<Harness />)
    const grid = screen.getByTestId('scroll')
    const boundary = Number(screen.getByTestId('boundary-2').textContent)

    act(() => {
      grid.scrollLeft = boundary
      grid.dispatchEvent(new Event('scroll'))
    })

    expect(screen.getByTestId('left-edge-idx').textContent).toBe('2')
    expect(screen.getByTestId('visible-start').textContent).toBe('2026-06-03')
  })

  it('the drag-end resync effect (a third unrounded indexAt call site) resolves the same sub-pixel scrollLeft correctly', () => {
    // Ending a drag must resynchronize the frozen left-edge date through the same rounded scroll inverse as ordinary scrolling.
    useStore.setState({ draggingAllocationId: 'a1' })
    render(<Harness />)
    const grid = screen.getByTestId('scroll')
    const boundary = Number(screen.getByTestId('boundary-3').textContent)

    act(() => {
      grid.scrollLeft = boundary - 0.4
    })
    act(() => {
      useStore.setState({ draggingAllocationId: null })
    })

    expect(screen.getByTestId('left-edge-idx').textContent).toBe('3')
    expect(screen.getByTestId('visible-start').textContent).toBe('2026-06-04')
  })
})

describe('useSchedulerViewport — viewport changes', () => {
  beforeEach(setupViewport)
  afterEach(teardownViewport)

  it("recenters with the new commit's focus offset after origin and focus change together", () => {
    render(<Harness />)
    const grid = screen.getByTestId('scroll')
    expect(grid.scrollLeft).toBe(0)

    act(() => {
      useStore.setState((state) => ({
        ui: {
          ...state.ui,
          originDate: '2026-08-01',
          focusDate: '2026-08-15',
          recenterToken: state.ui.recenterToken + 1,
        },
      }))
    })

    const currentFocusX = Number(screen.getByTestId('focus-x').textContent)
    expect(currentFocusX).toBeGreaterThan(0)
    expect(grid.scrollLeft).toBe(currentFocusX)
    expect(grid.style.getPropertyValue('--sched-scroll-left')).toBe(`${currentFocusX}px`)
  })

  it('clamps a zoom anchor whose week start falls before the timeline origin', () => {
    useStore.setState((state) => ({
      ui: {
        ...state.ui,

        originDate: '2026-06-03',
        focusDate: '2026-06-03',
      },
    }))
    render(<Harness calendarWeekStartsOn={1} />)
    const grid = screen.getByTestId('scroll')

    act(() => {
      grid.scrollLeft = 0
      grid.dispatchEvent(new Event('scroll'))
    })
    act(() => {
      useStore.setState((state) => ({ ui: { ...state.ui, zoom: 2 } }))
    })

    expect(grid.scrollLeft).toBe(0)
  })

  it('keeps the previous left-edge date when a narrower viewport clamps the old scroll offset', () => {
    vi.useFakeTimers()
    try {
      render(<Harness />)
      const grid = screen.getByTestId('scroll')
      const anchorOffset = Number(screen.getByTestId('anchor-x').textContent)
      expect(anchorOffset).toBeGreaterThan(0)

      act(() => {
        grid.scrollLeft = anchorOffset
        grid.dispatchEvent(new Event('scroll'))
      })
      expect(screen.getByTestId('visible-start').textContent).toBe('2026-07-21')

      act(() => {
        viewportWidth = 360
        // Simulate the browser reducing scrollLeft to the narrower layout's reachable range
        // before ResizeObserver reports the changed viewport width.
        grid.scrollLeft = Math.floor(anchorOffset / 2)
        grid.dispatchEvent(new Event('scroll'))
        notifyViewportResize?.()
        vi.runOnlyPendingTimers()
      })

      expect(grid.scrollLeft).toBe(Number(screen.getByTestId('anchor-x').textContent))
      expect(screen.getByTestId('left-edge-idx').textContent).toBe('50')

      act(() => {
        viewportWidth = 1200
        // A wider client can also clamp the existing offset before the wider column geometry is measured.
        grid.scrollLeft = Math.min(
          grid.scrollLeft,
          Number(screen.getByTestId('total-width').textContent) - viewportWidth
        )
        grid.dispatchEvent(new Event('scroll'))
        notifyViewportResize?.()
        vi.runOnlyPendingTimers()
      })

      expect(grid.scrollLeft).toBe(Number(screen.getByTestId('anchor-x').textContent))
      expect(screen.getByTestId('left-edge-idx').textContent).toBe('50')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('useSchedulerViewport — pending week snapping', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setupViewport()
  })
  afterEach(() => {
    teardownViewport()
    vi.useRealTimers()
  })

  it('cancels an idle snap when snapping is disabled before the timer fires', () => {
    const { rerender } = render(<Harness weekSnapEnabled />)
    const grid = screen.getByTestId('scroll')
    const boundary = Number(screen.getByTestId('boundary-2').textContent)

    act(() => {
      grid.scrollLeft = boundary
      grid.dispatchEvent(new Event('scroll'))
    })
    rerender(<Harness weekSnapEnabled={false} />)
    expect(vi.getTimerCount()).toBe(0)
    act(() => {
      vi.runAllTimers()
    })

    expect(grid.scrollLeft).toBe(boundary)
  })

  it('cancels an idle snap when the calendar week changes', () => {
    const { rerender } = render(<Harness weekSnapEnabled calendarWeekStartsOn={1} />)
    const grid = screen.getByTestId('scroll')
    const boundary = Number(screen.getByTestId('boundary-2').textContent)

    act(() => {
      grid.scrollLeft = boundary
      grid.dispatchEvent(new Event('scroll'))
    })
    rerender(<Harness weekSnapEnabled calendarWeekStartsOn={0} />)
    expect(vi.getTimerCount()).toBe(0)
    act(() => {
      vi.runAllTimers()
    })

    expect(grid.scrollLeft).toBe(boundary)
  })

  it('cancels an idle snap when zoom changes semantic geometry', () => {
    render(<Harness weekSnapEnabled />)
    const grid = screen.getByTestId('scroll')

    act(() => {
      grid.scrollLeft = Number(screen.getByTestId('boundary-2').textContent)
      grid.dispatchEvent(new Event('scroll'))
    })
    act(() => {
      useStore.setState((state) => ({ ui: { ...state.ui, zoom: 2 } }))
    })

    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('useSchedulerViewport — week snap lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setupViewport()
  })
  afterEach(() => {
    teardownViewport()
    vi.useRealTimers()
  })

  it('cancels a pending animation frame and permits new scroll work after semantics change', () => {
    const requestFrame = vi.mocked(window.requestAnimationFrame).mockImplementation(() => 42)
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame')
    const { rerender } = render(<Harness weekSnapEnabled />)
    const grid = screen.getByTestId('scroll')

    act(() => {
      grid.dispatchEvent(new Event('scroll'))
    })
    rerender(<Harness weekSnapEnabled={false} />)

    expect(cancelFrame).toHaveBeenCalledWith(42)
    act(() => {
      grid.dispatchEvent(new Event('scroll'))
    })
    expect(requestFrame).toHaveBeenCalledTimes(2)
  })

  it('snaps normally when its semantics remain current', () => {
    render(<Harness weekSnapEnabled />)
    const grid = screen.getByTestId('scroll')
    const boundary = Number(screen.getByTestId('boundary-2').textContent)

    act(() => {
      grid.scrollLeft = boundary
      grid.dispatchEvent(new Event('scroll'))
      vi.runAllTimers()
    })

    expect(grid.scrollLeft).toBe(0)
  })

  it('clears an idle snap when the viewport unmounts', () => {
    const { unmount } = render(<Harness weekSnapEnabled />)
    const grid = screen.getByTestId('scroll')

    act(() => {
      grid.scrollLeft = Number(screen.getByTestId('boundary-2').textContent)
      grid.dispatchEvent(new Event('scroll'))
    })
    expect(vi.getTimerCount()).toBe(1)

    unmount()

    expect(vi.getTimerCount()).toBe(0)
  })

  it('defaults week snapping to the stored test override when omitted', () => {
    try {
      localStorage.removeItem('capacitylens/snapToWeekStart')
      const { rerender } = render(<Harness weekSnapEnabled="default" />)
      const grid = screen.getByTestId('scroll')
      const boundary = Number(screen.getByTestId('boundary-2').textContent)

      act(() => {
        grid.scrollLeft = boundary
        grid.dispatchEvent(new Event('scroll'))
        vi.runAllTimers()
      })
      expect(grid.scrollLeft).toBe(0)

      localStorage.setItem('capacitylens/snapToWeekStart', 'off')
      rerender(<Harness weekSnapEnabled="default" />)
      act(() => {
        grid.scrollLeft = boundary
        grid.dispatchEvent(new Event('scroll'))
        vi.runAllTimers()
      })
      expect(grid.scrollLeft).toBe(boundary)
    } finally {
      localStorage.removeItem('capacitylens/snapToWeekStart')
    }
  })
})
