import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PermissionProvider } from './PermissionProvider'
import { AuthContext } from './authContext'
import type { AuthContextValue } from './authContext'
import { useCanEdit, usePermissionStatus, useRole } from './permissionContext'
import { resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import type { MasqueradeStatus } from './masqueradeApi'
import { isRole } from '@capacitylens/shared/account/types'
import { grantFor, masqueradeGrantFor } from '@/test/permissionGrants'

const permissionMocks = vi.hoisted(() => ({
  masqueradeStatus: vi.fn<() => Promise<MasqueradeStatus>>(async () => ({
    active: false,
    masqueradeToken: 'idle',
  })),
}))
vi.mock('./masqueradeApi', () => ({
  masqueradeApi: { status: permissionMocks.masqueradeStatus },
}))

const auth: AuthContextValue = {
  user: { id: 'u1' },
  refreshAuth: async () => {},
  signOut: async () => {},
}

function Probe() {
  const role = useRole()
  const status = usePermissionStatus()
  const editable = useCanEdit()
  return <div>{`${status}:${role ?? 'none'}:${editable ? 'edit' : 'read'}`}</div>
}

function renderProvider() {
  return render(
    <AuthContext.Provider value={auth}>
      <PermissionProvider>
        <Probe />
      </PermissionProvider>
    </AuthContext.Provider>
  )
}

function companyResponse(id: string, role: string) {
  return new Response(
    JSON.stringify({
      data: [{ id, name: 'Wayne Enterprises', role, ...(isRole(role) ? grantFor(role) : {}) }],
    }),
    { status: 200 }
  )
}

beforeEach(async () => {
  permissionMocks.masqueradeStatus
    .mockReset()
    .mockResolvedValue({ active: false, masqueradeToken: 'idle' })
  await resetStoreWithCompany()
  useStore.setState({ masquerade: { kind: 'inactive' } })
})

afterEach(() => {
  // Unmount before resetting store state and globals so the provider effect does not kick off a
  // fresh fetch against the real global fetch during teardown.
  cleanup()
  useStore.setState({ masquerade: { kind: 'inactive' } })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PermissionProvider', () => {
  it('resolves the active company role and edit capability from the company directory', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => companyResponse('acct-test', 'editor'))
    )
    renderProvider()
    expect(await screen.findByText('resolved:editor:edit')).toBeInTheDocument()
  })

  it('keeps view-as mode read-only without requesting the company directory', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    useStore.setState({
      activeCompanyId: 'a-studio',
      masquerade: {
        kind: 'active',
        state: {
          companyId: 'a-studio',
          targetUserId: 'u-viewer',
          targetName: 'Selina Kyle',
          effectiveRole: 'viewer',
          ...masqueradeGrantFor('viewer'),
          startedAt: '2026-09-01T10:00:00.000Z',
          expiresAt: '2999-09-01T10:15:00.000Z',
          token: 'session-token',
        },
      },
    })

    renderProvider()
    expect(await screen.findByText('resolved:viewer:read')).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('stays read-only when role lookup fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    renderProvider()
    expect(await screen.findByText('unavailable:viewer:read')).toBeInTheDocument()
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it('aborts an in-flight role lookup on unmount without logging', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let capturedSignal: AbortSignal | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        capturedSignal = init?.signal ?? undefined
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          })
        })
      })
    )

    const { unmount } = renderProvider()
    await vi.waitFor(() => {
      expect(capturedSignal).toBeDefined()
    })
    unmount()
    expect(capturedSignal?.aborted).toBe(true)
    // Let the aborted request's rejection run through every catch before checking the log.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(warnSpy).not.toHaveBeenCalled()
  })
})
