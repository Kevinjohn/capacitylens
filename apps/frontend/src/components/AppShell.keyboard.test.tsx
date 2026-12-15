import { beforeEach, describe, it, expect, vi } from 'vitest'
import { screen, act, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

describe('AppShell global shortcuts', () => {
  it('leaves sidebar and palette shortcuts to the mounted setup confirmation', async () => {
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
    useStore.getState().setSidebarOpen(true)
    const user = userEvent.setup()
    renderAppShell({})
    await user.click(await screen.findByTestId('getting-started-dismiss'))
    const dialog = screen.getByRole('alertdialog')
    within(dialog).getByRole('button', { name: 'No' }).focus()
    await user.keyboard('{Control>}b{/Control}{Control>}k{/Control}')
    expect(useStore.getState().sidebarOpen).toBe(true)
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    expect(dialog).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'No' }))
    await user.keyboard('{Control>}b{/Control}')
    expect(useStore.getState().sidebarOpen).toBe(false)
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
})

describe('AppShell command palette', () => {
  it('does not render a sidebar or mobile header search trigger', () => {
    renderAppShell({})

    expect(
      within(screen.getByTestId('app-sidebar')).queryByRole('button', { name: 'Search' })
    ).not.toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Search' })).toBeNull()
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
  })
  it('Ctrl+K with dirtyForm=true shows the unsaved-changes notice and does NOT open the palette', async () => {
    renderAppShell({})
    act(() => useStore.getState().setDirtyFormSource({ source: testDirtySource, dirty: true }))
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    })

    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    expect(
      await screen.findByText('You have unsaved changes — use Cancel or Save to close this dialog.')
    ).toBeInTheDocument()
  })
  it('Ctrl+K with dirtyForm=false opens the palette', () => {
    renderAppShell({})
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
