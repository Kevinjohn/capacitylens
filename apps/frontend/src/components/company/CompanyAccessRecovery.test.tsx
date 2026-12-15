import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useCompanySummaries } from '@/auth/useCompanySummaries'
import { createDeferred } from '@/test/createDeferred'
import { AuthContext } from '@/auth/authContext'
import { useStore } from '@/store/useStore'
import { loadPlanningData } from '@/test/fixtures'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import { CompanyAccessRecovery } from './CompanyAccessRecovery'

function DirectoryRecovery() {
  useCompanySummaries()
  return <CompanyAccessRecovery />
}

describe('Company access recovery', () => {
  beforeEach(() => {
    loadPlanningData(createEmptyAppData())
    useStore.getState().setCompanySummaries({ list: [] })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('keeps loading while the company directory is unresolved', () => {
    useStore.setState({ companySummariesLoadState: 'loading' })

    render(<CompanyAccessRecovery />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it.each([false, true])(
    'shows multiple-membership ambiguity before loading (complete=%s)',
    (complete) => {
      useStore.getState().setCompanySummaries({
        list: [
          { id: 'company-a', name: 'Wayne Enterprises', role: 'owner' },
          { id: 'company-b', name: 'Stark Industries', role: 'viewer' },
        ],
        complete,
      })

      render(<CompanyAccessRecovery />)

      expect(screen.getByRole('alert')).toHaveTextContent(
        'This installation has more than one company. Contact your administrator to resolve it.'
      )
      expect(screen.queryByText('Wayne Enterprises')).not.toBeInTheDocument()
    }
  )

  it('shows a server 409 ambiguity response even when its directory is incomplete', () => {
    useStore.getState().setCompanySummaries({ list: [], complete: false, ambiguous: true })
    render(<CompanyAccessRecovery />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This installation has more than one company. Contact your administrator to resolve it.'
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows the server membership guidance if no company is available', () => {
    render(<CompanyAccessRecovery />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ask an admin for an invite to join an existing company.'
    )
  })

  it('offers recovery after an initial directory failure and re-reads on Check again', async () => {
    const initial = createDeferred<Response>()
    const retry = createDeferred<Response>()
    const fetch = vi
      .fn()
      .mockImplementationOnce(() => initial.promise)
      .mockImplementationOnce(() => retry.promise)
    vi.stubGlobal('fetch', fetch)
    useStore.setState({ companySummariesComplete: false, companySummariesLoadState: 'idle' })
    const client = new QueryClient()
    const auth = {
      user: { id: 'selina', email: 'selina.kyle@wayne.example' },
      refreshAuth: vi.fn(async () => {}),
      signOut: vi.fn(async () => {}),
    }
    render(
      <AuthContext.Provider value={auth}>
        <QueryClientProvider client={client}>
          <DirectoryRecovery />
        </QueryClientProvider>
      </AuthContext.Provider>
    )

    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    await act(async () =>
      initial.resolve(Response.json({ errors: [{ message: 'Unavailable' }] }, { status: 503 }))
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not verify company access.')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
    const checkAgain = screen.getByRole('button', { name: 'Check again' })
    await waitFor(() => expect(checkAgain).toHaveFocus())

    fireEvent.click(checkAgain)
    expect(auth.refreshAuth).toHaveBeenCalledOnce()
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    await act(async () => retry.resolve(Response.json({ data: [] })))
    expect(screen.getByRole('alert')).toHaveTextContent('Ask an admin for an invite')
    expect(useStore.getState().companySummariesComplete).toBe(true)
  })

  it('names the signed-in account and offers Check again and Sign out', async () => {
    const auth = {
      user: { id: 'u1', email: 'selina.kyle@wayne.example' },
      refreshAuth: vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 0))),
      signOut: vi.fn(async () => {}),
    }
    render(
      <AuthContext.Provider value={auth}>
        <CompanyAccessRecovery />
      </AuthContext.Provider>
    )
    expect(screen.getByRole('heading', { name: 'No company access' })).toBeInTheDocument()
    expect(screen.getByText('Signed in as selina.kyle@wayne.example.')).toBeInTheDocument()
    expect(document.title).toBe('No company access · CapacityLens')
    const checkAgain = screen.getByRole('button', { name: 'Check again' })
    const revision = useStore.getState().membershipRevision
    fireEvent.click(checkAgain)
    fireEvent.click(checkAgain)
    expect(auth.refreshAuth).toHaveBeenCalledOnce()
    // The company list re-reads, so a restored membership leaves this screen.
    expect(useStore.getState().membershipRevision).toBe(revision + 1)
    await waitFor(() => expect(checkAgain).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce())
  })
})
