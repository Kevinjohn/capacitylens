import { beforeEach, describe, it, expect, vi } from 'vitest'
import type { Mock } from 'vitest'
import { screen, act, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanningCacheError } from '@/data/planning/planningErrors'
import { useStore } from '@/store/useStore'
import { setUpAppShellTests, renderAppShell } from '@/test/AppShellTestKit'

const i18nMocks = vi.hoisted(() => ({ syncLocaleFromCompany: vi.fn() }))
vi.mock('@/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n')>()),
  syncLocaleFromCompany: i18nMocks.syncLocaleFromCompany,
}))

setUpAppShellTests(i18nMocks.syncLocaleFromCompany)

const testDirtySource = Symbol('test dirty form')

beforeEach(() => {
  useStore.getState().setDirtyFormSource({ source: testDirtySource, dirty: false })
})

describe('AppShell undo/redo keyboard', () => {
  // The shortcuts drive the planning cache's typed history.
  function withPlanningHistorySpies(run: (spies: { undo: Mock; redo: Mock }) => void) {
    const { undoPlanning, redoPlanning } = useStore.getState()
    const spies = { undo: vi.fn(async () => true), redo: vi.fn(async () => true) }
    useStore.setState({ undoPlanning: spies.undo, redoPlanning: spies.redo })
    try {
      run(spies)
    } finally {
      useStore.setState({ undoPlanning, redoPlanning })
    }
  }

  it('⌘Z undoes through planning history, but is IGNORED while a form is dirty', () => {
    useStore.getState().setHydrated(true)
    renderAppShell({})

    withPlanningHistorySpies((spies) => {
      // A dirty form owns ⌘Z, undoing would revert the data behind the unsaved form (the
      // focus check alone misses non-text controls like a <select>), so it must be ignored.
      act(() => {
        useStore.getState().setDirtyFormSource({ source: testDirtySource, dirty: true })
      })
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true }))
      })
      expect(spies.undo).not.toHaveBeenCalled()

      act(() => {
        useStore.getState().setDirtyFormSource({ source: testDirtySource, dirty: false })
      })
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true }))
      })
      expect(spies.undo).toHaveBeenCalledOnce()

      act(() => {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'z', metaKey: true, shiftKey: true })
        )
      })
      expect(spies.redo).toHaveBeenCalledOnce()
    })
  })

  it('surfaces a rejected shortcut as an error notice unless planning state already shows it', async () => {
    useStore.getState().setHydrated(true)
    renderAppShell({})
    const { undoPlanning } = useStore.getState()
    try {
      // Swap the action inside act so the shortcut listener re-binds before the key press.
      act(() =>
        useStore.setState({ undoPlanning: () => Promise.reject(new Error('History is corrupt')) })
      )
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true }))
      })
      await waitFor(() =>
        expect(useStore.getState().notice).toEqual({
          message: 'History is corrupt',
          tone: 'error',
        })
      )

      act(() => useStore.getState().setNotice(null))
      // A stale revision is shown by refetching server state, so it must not also raise a toast.
      act(() =>
        useStore.setState({
          undoPlanning: () =>
            Promise.reject(
              new PlanningCacheError('The schedule changed.', 'E_STALE_REVISION', 409)
            ),
        })
      )
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true }))
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(useStore.getState().notice).toBeNull()
    } finally {
      useStore.setState({ undoPlanning })
    }
  })

  it('announces a completed shortcut undo and warns when the step has expired', async () => {
    useStore.getState().setHydrated(true)
    renderAppShell({})
    const { undoPlanning } = useStore.getState()
    try {
      act(() => useStore.setState({ undoPlanning: async () => true }))
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true }))
      })
      await waitFor(() =>
        expect(useStore.getState().notice).toEqual({ message: 'Change undone.', tone: 'info' })
      )

      act(() =>
        useStore.setState({
          undoPlanning: () =>
            Promise.reject(
              new PlanningCacheError('There is nothing to undo.', 'E_EMPTY_HISTORY', 409)
            ),
        })
      )
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true }))
      })
      await waitFor(() => expect(useStore.getState().notice?.tone).toBe('warning'))
      expect(useStore.getState().notice?.message).toMatch(/^Nothing was undone\. .* two hours/)
    } finally {
      useStore.setState({ undoPlanning })
    }
  })

  it('leaves sidebar, history and palette shortcuts to the mounted setup confirmation', async () => {
    const originalFetch = fetch
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input)
        if (url.includes('/getting-started')) {
          return Response.json({
            data: {
              dismissed: false,
              steps: {
                person: false,
                client: false,
                project: false,
                activity: false,
                scheduled: false,
              },
            },
          })
        }
        return originalFetch(input, init)
      })
    )
    const { undoPlanning, redoPlanning } = useStore.getState()
    const undo = vi.fn(async () => true)
    const redo = vi.fn(async () => true)
    useStore.setState({ undoPlanning: undo, redoPlanning: redo })
    useStore.getState().setSidebarOpen(true)
    const user = userEvent.setup()
    renderAppShell({})
    try {
      await user.click(await screen.findByTestId('getting-started-dismiss'))
      const dialog = screen.getByRole('alertdialog')
      within(dialog).getByRole('button', { name: 'No' }).focus()
      await user.keyboard(
        '{Control>}b{/Control}{Control>}z{/Control}{Control>}{Shift>}z{/Shift}{/Control}{Control>}k{/Control}'
      )
      expect(useStore.getState().sidebarOpen).toBe(true)
      expect(undo).not.toHaveBeenCalled()
      expect(redo).not.toHaveBeenCalled()
      expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
      expect(dialog).toBeVisible()
      await user.click(within(dialog).getByRole('button', { name: 'No' }))
      await user.keyboard(
        '{Control>}z{/Control}{Control>}{Shift>}z{/Shift}{/Control}{Control>}b{/Control}'
      )
      expect(undo).toHaveBeenCalledOnce()
      expect(redo).toHaveBeenCalledOnce()
      expect(useStore.getState().sidebarOpen).toBe(false)
    } finally {
      useStore.setState({ undoPlanning, redoPlanning })
    }
  })

  it('allows the palette shortcut while a nonmodal toast is visible', async () => {
    renderAppShell({})
    act(() => useStore.getState().setNotice('A persistent warning', 'warning'))
    await waitFor(() => expect(document.querySelector('[data-slot="toast"]')).toBeVisible())
    const user = userEvent.setup()
    await user.keyboard('{Control>}k{/Control}')
    expect(screen.getByTestId('command-palette')).toBeVisible()
    await user.keyboard('{Control>}k{/Control}')
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
  })

  it('ignores undo and redo while a clean dialog has focus on a non-text control', () => {
    useStore.getState().setHydrated(true)
    renderAppShell({})

    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.setAttribute('data-open', '')
    const button = document.createElement('button')
    dialog.append(button)
    document.body.append(dialog)

    try {
      withPlanningHistorySpies((spies) => {
        act(() => {
          button.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true })
          )
        })
        act(() => {
          button.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'z',
              metaKey: true,
              shiftKey: true,
              bubbles: true,
            })
          )
        })
        expect(spies.undo).not.toHaveBeenCalled()
        expect(spies.redo).not.toHaveBeenCalled()
      })
    } finally {
      dialog.remove()
    }
  })
})

describe('AppShell command palette dirty-form guard', () => {
  it('blocks sidebar search while an edit is unsaved', async () => {
    const user = userEvent.setup()
    renderAppShell({})
    act(() => useStore.getState().setDirtyFormSource({ source: testDirtySource, dirty: true }))
    await user.click(
      within(screen.getByTestId('app-sidebar')).getByRole('button', { name: 'Search' })
    )
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    expect(
      await screen.findByText('You have unsaved changes — use Cancel or Save to close this dialog.')
    ).toBeVisible()
  })
  it('Ctrl+K with dirtyForm=true shows the unsaved-changes notice and does NOT open the palette', async () => {
    useStore.getState().setHydrated(true)
    renderAppShell({})

    act(() => {
      useStore.getState().setDirtyFormSource({ source: testDirtySource, dirty: true })
    })
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    })

    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    // Toast notices mount through a portal asynchronously, so wait for the rendered message.
    expect(
      await screen.findByText('You have unsaved changes — use Cancel or Save to close this dialog.')
    ).toBeInTheDocument()
  })
  it('Ctrl+K with dirtyForm=false opens the palette', () => {
    useStore.getState().setHydrated(true)
    renderAppShell({})

    act(() => {
      useStore.getState().setDirtyFormSource({ source: testDirtySource, dirty: false })
    })
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    })

    expect(screen.getByTestId('command-palette')).toBeInTheDocument()
  })
  it('leaves Cmd/Ctrl+K to an existing dialog', () => {
    renderAppShell({})
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.setAttribute('data-open', '')
    document.body.appendChild(dialog)
    const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true })
    try {
      act(() => {
        window.dispatchEvent(event)
      })
      expect(event.defaultPrevented).toBe(false)
      expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    } finally {
      dialog.remove()
    }
  })
  it('ignores Cmd/Ctrl+K during IME composition', () => {
    renderAppShell({})
    const event = new KeyboardEvent('keydown', {
      key: 'k',
      metaKey: true,
      isComposing: true,
      cancelable: true,
    })
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(false)
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
  })
  it('keeps the palette open when the Ctrl+K keydown repeats', () => {
    renderAppShell({})

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, repeat: true }))
    })

    expect(screen.getByTestId('command-palette')).toBeInTheDocument()
  })
  it('closes the open palette with a second Ctrl+K', () => {
    renderAppShell({})

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    })
    expect(screen.getByTestId('command-palette')).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    })
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
  })
  it('leaves Ctrl+K to a later dialog even while the palette is open', () => {
    renderAppShell({})
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    })
    expect(screen.getByTestId('command-palette')).toBeInTheDocument()

    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.setAttribute('data-open', '')
    document.body.appendChild(dialog)
    const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true })
    try {
      act(() => {
        window.dispatchEvent(event)
      })
      expect(event.defaultPrevented).toBe(false)
      expect(screen.getByTestId('command-palette')).toBeInTheDocument()
    } finally {
      dialog.remove()
    }
  })
})
