import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_NAME_LENGTH } from '@capacitylens/shared/lib/strings'
import { AUTH_STATUS_QUERY_KEY } from '@/api/queryClient'
import type { AuthStatusResult } from '@/auth/authStatus'
import { AUTH_INVALIDATION_STORAGE_KEY, signOutAndReload } from '@/auth/signOut'
import { authApi } from '@/auth/authApi'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import { teamQueryKey } from '@/components/team/useTeamDirectory'
import { useStore } from '@/store/useStore'
import { createRequestLog } from '@/test/fetchRequests'
import { createDeferred } from '@/test/createDeferred'

vi.mock('@/components/settings/SecuritySection', () => ({
  SecuritySection: ({ activeDialog }: { activeDialog: string }) => (
    <section>
      {activeDialog === 'password'
        ? 'Password dialog open'
        : activeDialog === 'delete'
          ? 'Delete dialog open'
          : 'Personal security'}
    </section>
  ),
}))

import { AccountView } from './AccountView'
import { EditDisplayNameDialog } from './EditDisplayNameDialog'
import { makeTeamPageFields } from '@/test/teamPageFields'

const signOut = vi.fn()
const refreshAuth = vi.fn(async () => {})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  signOut.mockReset()
  refreshAuth.mockReset()
  refreshAuth.mockResolvedValue(undefined)
  useStore.getState().setNotice(null)
  localStorage.removeItem(AUTH_INVALIDATION_STORAGE_KEY)
})

function auth(): AuthContextValue {
  return {
    user: { id: 'u1', name: 'Diana Prince', email: 'diana@example.test' },
    refreshAuth,
    signOut,
  }
}

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { mutations: { networkMode: 'always' } } })
}

function renderAccount(cache = createTestQueryClient(), account = auth()) {
  const rendered = render(
    <QueryClientProvider client={cache}>
      <AuthContext.Provider value={account}>
        <AccountView />
      </AuthContext.Provider>
    </QueryClientProvider>,
    { reactStrictMode: true }
  )
  return { ...rendered, cache }
}

describe('AccountView', () => {
  it('groups the signed-in identity and security controls and reveals the full email on focus', async () => {
    const user = userEvent.setup()
    const email = 'wonder-woman-of-themyscira@justice-league-of-america.example.test'
    renderAccount(createTestQueryClient(), {
      ...auth(),
      user: { id: 'u1', name: 'Diana Prince', email },
    })

    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible()
    const identity = within(screen.getByRole('region', { name: 'Your identity' }))
    const security = within(screen.getByRole('region', { name: 'Security' }))
    expect(identity.getByText('Diana Prince')).toBeVisible()
    expect(identity.getByRole('button', { name: 'Edit name' })).toBeVisible()
    expect(security.getByRole('button', { name: 'Sign out' })).toBeVisible()
    const firstAction = security.getByRole('list').firstElementChild
    expect(firstAction).toHaveClass('sm:justify-between')
    expect(firstAction?.firstElementChild).toHaveTextContent(
      'Changing your password signs you out on all devices.'
    )
    expect(firstAction?.lastElementChild).toContainElement(
      security.getByRole('button', { name: 'Change password' })
    )
    const emailTrigger = identity.getByLabelText(email)

    await user.tab()
    expect(emailTrigger).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(email)
    await user.click(security.getByRole('button', { name: 'Change password' }))
    expect(screen.getByText('Password dialog open')).toBeInTheDocument()
  })

  it('opens the account deletion dialog from Security', () => {
    renderAccount()
    const security = within(screen.getByRole('region', { name: 'Security' }))

    fireEvent.click(security.getByRole('button', { name: 'Delete account' }))
    expect(screen.getByText('Delete dialog open')).toBeInTheDocument()
  })

  it('signs out immediately', () => {
    renderAccount()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('shows a sign-out failure beside the action and allows another attempt', async () => {
    const request = vi
      .spyOn(authApi, 'signOut')
      .mockRejectedValueOnce(new Error('Connection lost.'))
      .mockResolvedValueOnce({ data: null, error: null })
    signOut.mockImplementation(() => signOutAndReload({ reload: () => {} }))
    renderAccount()
    const button = screen.getByRole('button', { name: 'Sign out' })

    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection lost.')
    expect(button).toBeEnabled()

    fireEvent.click(button)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('shows the email once when the account has no display name', () => {
    renderAccount(createTestQueryClient(), {
      ...auth(),
      user: { id: 'u1', email: 'diana@example.test' },
    })
    const identity = within(screen.getByRole('region', { name: 'Your identity' }))
    expect(identity.getByText('diana@example.test', { exact: true })).toBeVisible()
  })

  it('edits the display name, patches auth cache, invalidates team cache, refreshes auth, closes the dialog, and shows a notice', async () => {
    const user = userEvent.setup()
    const log = createRequestLog()
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(async (input, init) => {
        log.record(input, init)
        return Response.json({
          data: { ok: true, name: 'Wonder Woman', changed: true, emailed: true },
        })
      })
    )

    const cache = createTestQueryClient()
    const teamKey = teamQueryKey({ userId: 'u1', companyId: 'c1', masqueradeGeneration: 0 }, 'c1')
    const initialAuth: AuthStatusResult = {
      kind: 'pass',
      user: { id: 'u1', name: 'Diana Prince', email: 'diana@example.test' },
    }
    cache.setQueryData<AuthStatusResult>(AUTH_STATUS_QUERY_KEY, initialAuth)
    cache.setQueryData(teamKey, {
      members: [],
      ...makeTeamPageFields([]),
      signInTrackingEnabled: false,
      resourceCandidates: [],
    })

    renderAccount(cache)
    await user.click(screen.getByRole('button', { name: 'Edit name' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit display name' })
    const input = screen.getByLabelText(/Display name/)
    const save = screen.getByRole('button', { name: 'Save name' })
    expect(input).toHaveValue('Diana Prince')
    expect(save).toBeDisabled()

    await user.clear(input)
    expect(screen.getByRole('alert')).toHaveTextContent('Name is required.')
    expect(save).toBeDisabled()

    fireEvent.change(input, { target: { value: 'A'.repeat(MAX_NAME_LENGTH + 1) } })
    expect(screen.getByRole('alert')).toHaveTextContent('This is too long.')
    expect(save).toBeDisabled()

    fireEvent.change(input, { target: { value: '  Wonder   Woman  ' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(save).toBeEnabled()

    await user.click(save)

    await waitFor(() => {
      expect(refreshAuth).toHaveBeenCalledOnce()
      expect(dialog).not.toBeInTheDocument()
    })
    const [request] = await log.read()
    expect(request?.method).toBe('PATCH')
    expect(request?.path).toBe('/api/v1/auth/account')
    expect(JSON.parse(String(request?.body))).toEqual({ name: 'Wonder Woman' })
    expect(cache.getQueryData<AuthStatusResult>(AUTH_STATUS_QUERY_KEY)).toMatchObject({
      kind: 'pass',
      user: { name: 'Wonder Woman' },
    })
    expect(cache.getQueryState(teamKey)?.isInvalidated).toBe(true)
    expect(useStore.getState().notice?.message).toBe('Display name updated.')
  })

  it('shows an API error inside the edit-name dialog and leaves caches untouched', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(async () =>
        Response.json({ errors: [{ message: 'Invalid name.' }] }, { status: 422 })
      )
    )

    const cache = createTestQueryClient()
    const teamKey = teamQueryKey({ userId: 'u1', companyId: 'c1', masqueradeGeneration: 0 }, 'c1')
    const initialAuth: AuthStatusResult = {
      kind: 'pass',
      user: { id: 'u1', name: 'Diana Prince', email: 'diana@example.test' },
    }
    cache.setQueryData<AuthStatusResult>(AUTH_STATUS_QUERY_KEY, initialAuth)
    cache.setQueryData(teamKey, {
      members: [],
      ...makeTeamPageFields([]),
      signInTrackingEnabled: false,
      resourceCandidates: [],
    })

    renderAccount(cache)
    await user.click(screen.getByRole('button', { name: 'Edit name' }))

    const input = screen.getByLabelText(/Display name/)
    fireEvent.change(input, { target: { value: 'Wonder Woman' } })
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid name.')
    expect(screen.getByRole('button', { name: 'Save name' })).toBeEnabled()
    expect(screen.getByRole('dialog', { name: 'Edit display name' })).toBeInTheDocument()
    expect(refreshAuth).not.toHaveBeenCalled()
    expect(cache.getQueryData<AuthStatusResult>(AUTH_STATUS_QUERY_KEY)).toMatchObject({
      kind: 'pass',
      user: { name: 'Diana Prince' },
    })
    expect(cache.getQueryState(teamKey)?.isInvalidated).toBe(false)
  })

  it('leaves close and notice alone when the dialog unmounts during the auth refresh', async () => {
    const user = userEvent.setup()
    const authRefresh = createDeferred()
    const onUpdated = vi.fn(() => authRefresh.promise)
    const onClose = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(async () =>
        Response.json({ data: { ok: true, name: 'Wonder Woman', changed: true, emailed: true } })
      )
    )
    const { unmount } = render(
      <QueryClientProvider client={createTestQueryClient()}>
        <EditDisplayNameDialog currentName="Diana Prince" onClose={onClose} onUpdated={onUpdated} />
      </QueryClientProvider>,
      { reactStrictMode: true }
    )

    fireEvent.change(screen.getByLabelText(/Display name/), {
      target: { value: 'Wonder Woman' },
    })
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    await waitFor(() => expect(onUpdated).toHaveBeenCalledOnce())

    unmount()
    await act(async () => authRefresh.resolve())

    expect(onClose).not.toHaveBeenCalled()
    expect(useStore.getState().notice).toBeNull()
  })

  it('closes on Escape without an unsaved-changes prompt after reverting back to the current name', async () => {
    const user = userEvent.setup()
    renderAccount()
    await user.click(screen.getByRole('button', { name: 'Edit name' }))

    const input = screen.getByLabelText(/Display name/)
    fireEvent.change(input, { target: { value: 'Wonder Woman' } })
    fireEvent.change(input, { target: { value: 'Diana Prince' } })
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog', { name: 'Edit display name' })).not.toBeInTheDocument()
    expect(useStore.getState().notice).toBeNull()
  })

  it('prevents dismissal and editing while save and auth refresh are in flight without prompting unsaved changes', async () => {
    const user = userEvent.setup()
    let resolveUpdate!: (response: Response) => void
    let resolveRefresh!: () => void
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(
        () =>
          new Promise((resolve) => {
            resolveUpdate = resolve
          })
      )
    )
    refreshAuth.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveRefresh = resolve
        })
    )

    renderAccount()
    await user.click(screen.getByRole('button', { name: 'Edit name' }))

    const input = screen.getByLabelText(/Display name/)
    fireEvent.change(input, { target: { value: 'Wonder Woman' } })
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(input).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: 'Edit display name' })).toBeInTheDocument()
    expect(useStore.getState().notice).toBeNull()

    resolveUpdate(
      Response.json({
        data: { ok: true, name: 'Wonder Woman', changed: true, emailed: true },
      })
    )

    await waitFor(() => expect(refreshAuth).toHaveBeenCalledOnce())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: 'Edit display name' })).toBeInTheDocument()
    expect(useStore.getState().notice).toBeNull()

    resolveRefresh()

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit display name' })).not.toBeInTheDocument()
    })
  })
})
