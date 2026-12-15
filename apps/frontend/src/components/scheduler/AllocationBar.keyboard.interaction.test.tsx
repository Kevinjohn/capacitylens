import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { screen, fireEvent, act, render as renderTestingLibrary } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { m } from '@/i18n'
import { AllocationBar } from './AllocationBar'
import { PermissionContext } from '@/auth/permissionContext'
import { PlanningCacheError } from '@/data/planning/planningErrors'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany } from '@/test/fixtures'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { buildVisibleRange } from '@/store/selectors'
import { TooltipProvider } from '@/components/ui/tooltip'
import { GEOM, indexAtClientX } from '@/test/schedulerTestKit'
import { SchedulerGridRoot } from '@/test/SchedulerGridRoot'

import {
  barFor,
  getStoredAllocation,
  createAllocation,
  settlePlanning,
} from '@/test/allocationBarInteractionTestKit'
import { permissionValue } from '@/test/permissionGrants'

function OwnerPermissionsAndTooltip({ children }: { children: ReactNode }) {
  return (
    <SchedulerGridRoot>
      <OwnerPermissions>
        <TooltipProvider>{children}</TooltipProvider>
      </OwnerPermissions>
    </SchedulerGridRoot>
  )
}

function render(ui: ReactNode) {
  return renderTestingLibrary(ui, { wrapper: OwnerPermissionsAndTooltip })
}

beforeEach(async () => resetStoreWithCompany())
afterEach(() => vi.restoreAllMocks())

describe('AllocationBar keyboard focus and popover interactions', () => {
  it('shows a detail popover on hover and hides it on leave', async () => {
    const a = await createAllocation()
    render(
      <AllocationBar
        bar={{ ...barFor(a), project: 'Project Watchtower', client: 'Ferris' }}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )
    const bar = screen.getByTestId('allocation-bar')

    expect(screen.queryByTestId('allocation-popover')).toBeNull()
    await userEvent.hover(bar)
    const pop = screen.getByTestId('allocation-popover')
    expect(pop).toHaveTextContent('Project Watchtower')
    expect(pop).toHaveTextContent('Ferris')
    expect(pop.querySelector('.text-2xs.text-faint')).toBeNull()
    expect(bar).toHaveAccessibleDescription(
      'Drag to move · edges to resize · drop on another row to reassign'
    )
    await userEvent.unhover(bar)
    expect(screen.queryByTestId('allocation-popover')).toBeNull()
  })

  it.each([
    ['hover', 'armed', (bar: HTMLElement) => fireEvent.mouseEnter(bar)],
    ['focus', 'armed', (bar: HTMLElement) => fireEvent.focus(bar)],
    ['hover', 'dragging', (bar: HTMLElement) => fireEvent.mouseEnter(bar)],
    ['focus', 'dragging', (bar: HTMLElement) => fireEvent.focus(bar)],
  ])('suppresses %s while a pointer gesture is %s', async (_, phase, openPopover) => {
    const allocation = await createAllocation()
    render(
      <AllocationBar
        bar={barFor(allocation)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )
    const bar = screen.getByTestId('allocation-bar')
    openPopover(bar)
    expect(screen.getByTestId('allocation-popover')).toBeInTheDocument()

    fireEvent.pointerDown(bar, { clientX: 5, button: 0, pointerId: 1 })
    const releaseX = phase === 'dragging' ? 9 : 5
    fireEvent.pointerMove(document, { clientX: releaseX, pointerId: 1 })
    expect(useStore.getState().draggingAllocationId).toBe(
      phase === 'dragging' ? allocation.id : null
    )
    openPopover(bar)

    // During a drag, the preview hides the popover even if it was reopened.
    // Releasing the pointer proves the hover or focus did not leave it open.
    expect(screen.queryByTestId('allocation-popover')).toBeNull()
    fireEvent.pointerUp(document, { clientX: releaseX, button: 0, pointerId: 1 })
    expect(useStore.getState().draggingAllocationId).toBeNull()
    expect(screen.queryByTestId('allocation-popover')).toBeNull()

    openPopover(bar)
    expect(screen.getByTestId('allocation-popover')).toBeInTheDocument()
  })

  describe('Escape closes the focus popover (keyboard accessibility)', () => {
    it('gets visible popover separators from the message catalogue', async () => {
      const projectClientMessage = vi.spyOn(m, 'scheduler_bar_pop_project_client')
      const statusMessage = vi.spyOn(m, 'scheduler_bar_pop_status')
      const allocation = await createAllocation({ status: 'tentative' })
      render(
        <AllocationBar
          bar={{ ...barFor(allocation), project: 'Project Watchtower', client: 'Ferris' }}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )

      fireEvent.mouseEnter(screen.getByTestId('allocation-bar'))

      expect(projectClientMessage).toHaveBeenCalledWith({
        project: 'Project Watchtower',
        client: 'Ferris',
      })
      expect(statusMessage).toHaveBeenCalledWith({ status: 'Tentative' })
      expect(screen.getByTestId('allocation-popover')).toHaveTextContent(
        'Project Watchtower · Ferris'
      )
      expect(screen.getByTestId('allocation-popover')).toHaveTextContent('8h/day · Tentative')
    })

    it('keeps Viewer details in the tab order without enabling allocation edits', async () => {
      const user = userEvent.setup()
      const allocation = await createAllocation({ note: 'Call the client before kickoff' })
      const onEdit = vi.fn()
      useStore.getState().setBarLabelPref({ key: 'showClient', value: false })
      useStore.getState().setBarLabelPref({ key: 'showProject', value: false })
      render(
        <PermissionContext.Provider value={permissionValue('viewer', 'resolved')}>
          <AllocationBar
            bar={{ ...barFor(allocation), project: 'Project Watchtower', client: 'Ferris' }}
            geom={GEOM}
            indexAtClientX={indexAtClientX}
            onEdit={onEdit}
          />
        </PermissionContext.Provider>
      )
      const bar = screen.getByTestId('allocation-bar')

      expect(bar).toHaveAttribute('role', 'img')
      expect(bar).toHaveAttribute('tabindex', '0')
      expect(bar).not.toHaveTextContent('Project Watchtower')
      expect(bar).not.toHaveTextContent('Ferris')
      expect(screen.queryByTestId('resize-start')).toBeNull()
      expect(screen.queryByTestId('resize-end')).toBeNull()

      await user.tab()
      expect(document.activeElement).toBe(bar)
      const popover = screen.getByTestId('allocation-popover')
      expect(popover).toHaveTextContent('Project Watchtower')
      expect(popover).toHaveTextContent('Call the client before kickoff')
      expect(popover.querySelector('.text-2xs.text-faint')).toBeNull()
      expect(bar).toHaveAccessibleDescription('Read-only allocation details')
      expect(popover).not.toHaveTextContent(/drag|resize|reassign/i)
      expect(bar).toHaveAccessibleName(
        /Wires, Project Watchtower · Ferris, 8h per day, 1 Jun to 3 Jun, note: Call the client before kickoff\./
      )
      expect(bar).not.toHaveAccessibleName(/Confirmed/)
      const details = [...popover.querySelectorAll('div.text-muted-foreground')].find((element) =>
        element.textContent.includes('h/day')
      )
      expect(details).toBeDefined()
      expect(details).toHaveTextContent('1 – 3 Jun · 8h/day')
      expect(details).not.toHaveTextContent('Confirmed')

      await user.keyboard('{Escape}')
      expect(screen.queryByTestId('allocation-popover')).toBeNull()
      expect(document.activeElement).toBe(bar)

      await user.keyboard('{Enter}{Space}{ArrowRight}')
      expect(onEdit).not.toHaveBeenCalled()
      expect(
        useStore.getState().data.allocations.find((candidate) => candidate.id === allocation.id)
      ).toEqual(allocation)
    })

    it('omits the confirmed annotation cleanly when hours are hidden', async () => {
      const allocation = await createAllocation()
      render(
        <AllocationBar
          bar={{ ...barFor(allocation), external: true }}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      const bar = screen.getByTestId('allocation-bar')

      fireEvent.mouseEnter(bar)
      const popover = screen.getByTestId('allocation-popover')
      const details = popover.querySelector('div.text-muted-foreground')
      expect(details).toHaveTextContent('1 – 3 Jun')
      expect(details).not.toHaveTextContent(/Confirmed| ·/)
      expect(bar).toHaveAccessibleName(/Wires, 1 Jun to 3 Jun\./)
      expect(bar).not.toHaveAccessibleName(/Confirmed|, ,/)
    })

    it.each([
      ['tentative', 'Tentative'],
      ['completed', 'Completed'],
    ] as const)('keeps the %s annotation in popover and accessible name', async (status, label) => {
      const allocation = await createAllocation({ status })
      render(
        <AllocationBar
          bar={barFor(allocation)}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      const bar = screen.getByTestId('allocation-bar')

      fireEvent.mouseEnter(bar)
      expect(
        screen.getByTestId('allocation-popover').querySelector('div.text-muted-foreground')
      ).toHaveTextContent(`1 – 3 Jun · 8h/day · ${label}`)
      expect(bar).toHaveAccessibleName(new RegExp(`8h per day, ${label}, 1 Jun to 3 Jun\\.`))
    })
    it('closes an open popover on Escape while KEEPING focus on the bar', async () => {
      const allocation = await createAllocation()
      render(
        <AllocationBar
          bar={{ ...barFor(allocation), project: 'Project Watchtower', client: 'Ferris' }}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      const bar = screen.getByTestId('allocation-bar')

      act(() => bar.focus())
      expect(document.activeElement).toBe(bar)
      expect(screen.getByTestId('allocation-popover')).toBeInTheDocument()

      fireEvent.keyDown(bar, { key: 'Escape' })
      await settlePlanning()
      expect(screen.queryByTestId('allocation-popover')).toBeNull()
      expect(document.activeElement).toBe(bar)
    })

    it('reopens on a fresh focus EDGE (blur then refocus) after an Escape-close', async () => {
      const allocation = await createAllocation()
      render(
        <AllocationBar
          bar={barFor(allocation)}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      const bar = screen.getByTestId('allocation-bar')

      act(() => bar.focus())
      fireEvent.keyDown(bar, { key: 'Escape' })
      await settlePlanning()
      expect(screen.queryByTestId('allocation-popover')).toBeNull()

      act(() => bar.blur())
      act(() => bar.focus())
      expect(screen.getByTestId('allocation-popover')).toBeInTheDocument()
    })
    it('does NOT swallow Escape mid-drag — the gesture hook still cancels the drag', async () => {
      const allocation = await createAllocation()
      render(
        <AllocationBar
          bar={barFor(allocation)}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      const bar = screen.getByTestId('allocation-bar')

      fireEvent.pointerDown(bar, { clientX: 50, button: 0 })
      document.dispatchEvent(new MouseEvent('pointermove', { clientX: 120, bubbles: true }))
      expect(useStore.getState().draggingAllocationId).toBe(allocation.id)

      fireEvent.keyDown(bar, { key: 'Escape' })
      await settlePlanning()
      expect(getStoredAllocation(allocation.id).startDate).toBe('2026-06-01')
      expect(useStore.getState().draggingAllocationId).toBeNull()

      document.dispatchEvent(new MouseEvent('pointerup', { clientX: 300, bubbles: true }))
      await settlePlanning()
      expect(getStoredAllocation(allocation.id).startDate).toBe('2026-06-01')
    })

    it('lets Escape PROPAGATE to ancestor handlers when the popover is closed', async () => {
      const allocation = await createAllocation()
      const ancestorEsc = vi.fn()
      render(
        <div data-testid="ancestor" onKeyDown={(event) => event.key === 'Escape' && ancestorEsc()}>
          <AllocationBar
            bar={barFor(allocation)}
            geom={GEOM}
            indexAtClientX={indexAtClientX}
            onEdit={vi.fn()}
          />
        </div>
      )
      const bar = screen.getByTestId('allocation-bar')

      expect(screen.queryByTestId('allocation-popover')).toBeNull()
      fireEvent.keyDown(bar, { key: 'Escape' })
      await settlePlanning()
      expect(ancestorEsc).toHaveBeenCalledTimes(1)

      act(() => bar.focus())
      expect(screen.getByTestId('allocation-popover')).toBeInTheDocument()
      fireEvent.keyDown(bar, { key: 'Escape' })
      await settlePlanning()
      expect(screen.queryByTestId('allocation-popover')).toBeNull()
      expect(ancestorEsc).toHaveBeenCalledTimes(1)
    })
  })

  it('opens the editor on Enter (keyboard operable)', async () => {
    const a = await createAllocation()
    const onEdit = vi.fn()
    render(
      <AllocationBar bar={barFor(a)} geom={GEOM} indexAtClientX={indexAtClientX} onEdit={onEdit} />
    )
    fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'Enter' })
    await settlePlanning()
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(a.id)
  })
  it('moves with arrow keys and resizes with Shift+arrow (keyboard equivalent of drag)', async () => {
    const a = await createAllocation()
    const { rerender } = render(
      <AllocationBar bar={barFor(a)} geom={GEOM} indexAtClientX={indexAtClientX} onEdit={vi.fn()} />
    )

    fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'ArrowRight' })
    await settlePlanning()
    let moved = getStoredAllocation(a.id)
    expect([moved.startDate, moved.endDate]).toEqual(['2026-06-02', '2026-06-04'])

    rerender(
      <AllocationBar
        bar={barFor(moved)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )
    fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'ArrowRight', shiftKey: true })
    await settlePlanning()
    moved = getStoredAllocation(a.id)
    expect([moved.startDate, moved.endDate]).toEqual(['2026-06-02', '2026-06-05'])
  })

  it('leaves a stale-revision keyboard move to the refetched schedule without a toast', async () => {
    const allocation = await createAllocation()
    const original = useStore.getState().updateAllocation
    useStore.setState({
      updateAllocation: () =>
        Promise.reject(new PlanningCacheError('The schedule changed.', 'E_STALE_REVISION', 409)),
    })
    try {
      render(
        <AllocationBar
          bar={barFor(allocation)}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'ArrowRight' })
      await settlePlanning()
      expect(useStore.getState().notice).toBeNull()
    } finally {
      useStore.setState({ updateAllocation: original })
    }
  })

  it("rejects and announces a keyboard move beyond the person's availability", async () => {
    const allocation = await createAllocation()
    await useStore
      .getState()
      .updateResource(allocation.resourceId, { lastAvailableDate: '2026-06-03' })
    render(
      <AllocationBar
        bar={barFor(allocation)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )

    // The server owns availability and attribution; the browser surfaces its refusal.
    getStubPlanningTransport().failNext(
      new PlanningCacheError('The allocation ends after this person is available.', undefined, 422)
    )
    fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'ArrowRight' })
    await settlePlanning()

    expect(getStoredAllocation(allocation.id)).toMatchObject({
      startDate: '2026-06-01',
      endDate: '2026-06-03',
    })
    expect(useStore.getState().notice).toMatchObject({ tone: 'error' })
    expect(useStore.getState().notice?.message).toMatch(/after this person is available/i)
  })

  it('refuses a keyboard nudge that would unmount the bar beyond the visible timeline', async () => {
    useStore.getState().setOriginDate('2026-06-01')
    useStore.getState().setZoom(1)
    const lastVisibleDay = buildVisibleRange(useStore.getState().ui).end
    const allocation = await createAllocation({
      startDate: lastVisibleDay,
      endDate: lastVisibleDay,
      ignoreWorkingDays: true,
    })
    render(
      <AllocationBar
        bar={barFor(allocation)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )

    fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'ArrowRight' })
    await settlePlanning()

    expect(
      useStore.getState().data.allocations.find((candidate) => candidate.id === allocation.id)
    ).toMatchObject({
      startDate: lastVisibleDay,
      endDate: lastVisibleDay,
    })
    expect(useStore.getState().notice?.message).toMatch(/outside the visible timeline/i)
  })
  it('keeps a keyboard-moved bar focused and scrolls it to the nearest visible position', async () => {
    useStore.getState().setOriginDate('2026-06-01')
    useStore.getState().setZoom(1)
    const allocation = await createAllocation()
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)
      return 1
    })
    const scrollIntoView = vi.fn()
    try {
      render(
        <AllocationBar
          bar={barFor(allocation)}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      const bar = screen.getByTestId('allocation-bar')
      bar.scrollIntoView = scrollIntoView
      bar.focus()

      fireEvent.keyDown(bar, { key: 'ArrowRight' })
      await settlePlanning()

      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
      expect(bar).toHaveFocus()
    } finally {
      raf.mockRestore()
    }
  })
  it('cancels replaced focus work and runs only the latest keyboard operation', async () => {
    const callbacks: FrameRequestCallback[] = []
    const requestFrame = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        callbacks.push(callback)
        return callbacks.length
      })
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    const allocation = await createAllocation()
    const { rerender, unmount } = render(
      <AllocationBar
        bar={barFor(allocation)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )

    try {
      const bar = screen.getByTestId('allocation-bar')
      fireEvent.keyDown(bar, { key: 'ArrowRight' })
      await settlePlanning()
      // The typed write publishes the moved row; the second press starts from it as the grid would.
      rerender(
        <AllocationBar
          bar={barFor(getStoredAllocation(allocation.id))}
          geom={GEOM}
          indexAtClientX={indexAtClientX}
          onEdit={vi.fn()}
        />
      )
      fireEvent.keyDown(bar, { key: 'ArrowRight' })
      await settlePlanning()

      expect(cancelFrame).toHaveBeenCalledWith(1)
      expect(requestFrame).toHaveBeenCalledTimes(2)
      callbacks[1]?.(0)
      expect(bar).toHaveFocus()
    } finally {
      unmount()
      requestFrame.mockRestore()
      cancelFrame.mockRestore()
    }
  })

  it('cancels pending keyboard focus when the allocation bar unmounts', async () => {
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 41)
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    const allocation = await createAllocation()
    const { unmount } = render(
      <AllocationBar
        bar={barFor(allocation)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )

    fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'ArrowRight' })
    await settlePlanning()
    unmount()

    expect(cancelFrame).toHaveBeenCalledWith(41)
    requestFrame.mockRestore()
    cancelFrame.mockRestore()
  })

  it('does not focus a matching allocation id after the active company changes', async () => {
    let callback: FrameRequestCallback | undefined
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((next) => {
      callback = next
      return 51
    })
    const allocation = await createAllocation()
    render(
      <AllocationBar
        bar={barFor(allocation)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )
    const bar = screen.getByTestId('allocation-bar')
    const focus = vi.spyOn(bar, 'focus')

    fireEvent.keyDown(bar, { key: 'ArrowRight' })
    await settlePlanning()
    useStore.setState({ activeCompanyId: 'other-company' })
    callback?.(0)

    expect(focus).not.toHaveBeenCalled()
    requestFrame.mockRestore()
  })
  it('does not write, add undo history or announce when a keyboard resize is pinned', async () => {
    const allocation = await createAllocation({ startDate: '2026-06-06', endDate: '2026-06-07' })
    render(
      <AllocationBar
        bar={barFor(allocation)}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )
    const before = useStore.getState()
    const storedBefore = before.data.allocations.find((candidate) => candidate.id === allocation.id)

    // Alt resizes the start edge. Advancing within this weekend-only span must pin to the original
    // Saturday rather than snapping backward to Friday and widening the allocation.
    fireEvent.keyDown(screen.getByTestId('allocation-bar'), { key: 'ArrowRight', altKey: true })
    await settlePlanning()

    const after = useStore.getState()
    expect(after.data.allocations.find((candidate) => candidate.id === allocation.id)).toBe(
      storedBefore
    )
    expect(after.planning.revision).toBe(before.planning.revision)
    expect(after.srAnnouncement).toBeNull()
  })
})
