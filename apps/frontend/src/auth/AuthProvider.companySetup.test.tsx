import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { MasqueradeBootstrapStatus } from './masqueradeApi'
import {
  renderFreshProvider,
  makeBootstrapResponse,
  makeMeResponse,
} from '@/test/AuthProviderTestKit'
import { grantFor } from '@/test/permissionGrants'
import { readRequestTarget } from '@/test/fetchRequests'

const authBootstrapMocks = vi.hoisted(() => ({
  masqueradeStatus: vi.fn<() => Promise<MasqueradeBootstrapStatus>>(async () => ({
    active: false,
    masqueradeToken: 'idle',
  })),
}))
vi.mock('./masqueradeApi', () => ({
  masqueradeApi: { status: authBootstrapMocks.masqueradeStatus },
}))

afterEach(() => {
  authBootstrapMocks.masqueradeStatus
    .mockReset()
    .mockResolvedValue({ active: false, masqueradeToken: 'idle' })
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('gates company hydration behind authenticated company setup and opens scheduling after confirmation', async () => {
  let created = false
  const fetch = vi.fn(async (url: RequestInfo | URL, options?: RequestInit) => {
    if (readRequestTarget(url, options).method === 'POST') {
      created = true
      return makeMeResponse(201, { companyId: 'wayne' })
    }
    const { path } = readRequestTarget(url, options)
    if (path.endsWith('/api/v1/bootstrap')) {
      return makeBootstrapResponse(200, {
        user: { id: 'bruce', email: 'bruce@wayne.example', name: 'Bruce Wayne' },
        companySetupRequired: !created,
      })
    }
    return makeMeResponse(200, {
      user: { id: 'bruce', email: 'bruce@wayne.example', name: 'Bruce Wayne' },
      companySetupRequired: !created,
    })
  })
  vi.stubGlobal('fetch', fetch)
  const { AuthProvider } = await renderFreshProvider()
  const ready = vi.fn()
  render(
    <AuthProvider onCompanyAccessReady={ready}>
      <div>schedule-ready</div>
    </AuthProvider>
  )
  await screen.findByRole('heading', { name: 'Set up your company' })
  expect(ready).not.toHaveBeenCalled()
  expect(screen.queryByText('schedule-ready')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  await screen.findByText('schedule-ready')
  await waitFor(() => expect(ready).toHaveBeenCalledOnce())
})

it('adopts a same-user company created in another browser only after confirming Owner access', async () => {
  let createdElsewhere = false
  const fetch = vi.fn(async (url: RequestInfo | URL, options?: RequestInit) => {
    const target = readRequestTarget(url, options)
    if (target.method === 'POST') {
      createdElsewhere = true
      return makeMeResponse(409, {
        errors: [{ message: 'First company setup is unavailable for this installation.' }],
      })
    }
    if (target.path.endsWith('/api/v1/companies')) {
      throw new Error('Unexpected /api/v1/companies request during setup conflict')
    }
    if (target.path.endsWith('/api/v1/bootstrap')) {
      return makeBootstrapResponse(
        200,
        {
          user: { id: 'bruce', email: 'bruce@wayne.example' },
          companySetupRequired: !createdElsewhere,
        },
        createdElsewhere
          ? {
              companies: {
                ambiguous: false,
                items: [
                  {
                    id: 'wayne',
                    name: 'Wayne Enterprises',
                    role: 'owner',
                    ...grantFor('owner'),
                  },
                ],
              },
            }
          : undefined
      )
    }
    return makeMeResponse(200, {
      user: { id: 'bruce', email: 'bruce@wayne.example' },
      companySetupRequired: !createdElsewhere,
    })
  })
  vi.stubGlobal('fetch', fetch)
  const { AuthProvider } = await renderFreshProvider()
  const ready = vi.fn()
  render(
    <AuthProvider onCompanyAccessReady={ready}>
      <div>schedule-ready</div>
    </AuthProvider>
  )
  await screen.findByRole('heading', { name: 'Set up your company' })
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  await screen.findByText('schedule-ready')
  await waitFor(() => expect(ready).toHaveBeenCalledOnce())
  expect(
    fetch.mock.calls.filter(([url, options]) => readRequestTarget(url, options).method === 'POST')
  ).toHaveLength(1)
  expect(
    fetch.mock.calls.filter(([url, options]) =>
      readRequestTarget(url, options).path.endsWith('/api/v1/companies')
    )
  ).toHaveLength(0)
})

it('keeps a conflicting setup refusal visible when the user has no company access', async () => {
  const fetch = vi.fn(async (url: RequestInfo | URL, options?: RequestInit) => {
    const target = readRequestTarget(url, options)
    if (target.method === 'POST') {
      return makeMeResponse(409, {
        errors: [{ message: 'First company setup is unavailable for this installation.' }],
      })
    }
    if (target.path.endsWith('/api/v1/companies')) {
      throw new Error('Unexpected /api/v1/companies request during setup conflict')
    }
    if (target.path.endsWith('/api/v1/bootstrap')) {
      return makeBootstrapResponse(200, {
        user: { id: 'bruce', email: 'bruce@wayne.example' },
        companySetupRequired: true,
      })
    }
    return makeMeResponse(200, {
      user: { id: 'bruce', email: 'bruce@wayne.example' },
      companySetupRequired: true,
    })
  })
  vi.stubGlobal('fetch', fetch)
  const { AuthProvider } = await renderFreshProvider()
  const ready = vi.fn()
  render(
    <AuthProvider onCompanyAccessReady={ready}>
      <div>schedule-ready</div>
    </AuthProvider>
  )
  await screen.findByRole('heading', { name: 'Set up your company' })
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('First company setup is unavailable')
  expect(ready).not.toHaveBeenCalled()
  expect(screen.queryByText('schedule-ready')).not.toBeInTheDocument()
  expect(
    fetch.mock.calls.filter(([url, options]) => readRequestTarget(url, options).method === 'POST')
  ).toHaveLength(1)
})

it('keeps a conflicting setup refusal visible when the user is not the sole company owner', async () => {
  let conflicted = false
  const fetch = vi.fn(async (url: RequestInfo | URL, options?: RequestInit) => {
    const target = readRequestTarget(url, options)
    if (target.method === 'POST') {
      conflicted = true
      return makeMeResponse(409, {
        errors: [{ message: 'First company setup is unavailable for this installation.' }],
      })
    }
    if (target.path.endsWith('/api/v1/bootstrap')) {
      return makeBootstrapResponse(
        200,
        {
          user: { id: 'bruce', email: 'bruce@wayne.example' },
          companySetupRequired: !conflicted,
        },
        conflicted
          ? {
              companies: {
                ambiguous: false,
                items: [
                  {
                    id: 'wayne',
                    name: 'Wayne Enterprises',
                    role: 'viewer',
                    ...grantFor('viewer'),
                  },
                ],
              },
            }
          : undefined
      )
    }
    throw new Error(`Unexpected read: ${target.path}`)
  })
  vi.stubGlobal('fetch', fetch)
  const { AuthProvider } = await renderFreshProvider()
  const ready = vi.fn()
  render(
    <AuthProvider onCompanyAccessReady={ready}>
      <div>schedule-ready</div>
    </AuthProvider>
  )
  await screen.findByRole('heading', { name: 'Set up your company' })
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('First company setup is unavailable')
  expect(ready).not.toHaveBeenCalled()
  expect(screen.queryByText('schedule-ready')).not.toBeInTheDocument()
})

it('reports a verification error on setup conflict when bootstrap fails', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  let conflicted = false
  const fetch = vi.fn(async (url: RequestInfo | URL, options?: RequestInit) => {
    const target = readRequestTarget(url, options)
    if (target.method === 'POST') {
      conflicted = true
      return makeMeResponse(409, {
        errors: [{ message: 'First company setup is unavailable for this installation.' }],
      })
    }
    if (target.path.endsWith('/api/v1/bootstrap')) {
      if (conflicted) {
        return makeMeResponse(503, { errors: [{ message: 'Unavailable' }] })
      }
      return makeBootstrapResponse(200, {
        user: { id: 'bruce', email: 'bruce@wayne.example' },
        companySetupRequired: true,
      })
    }
    throw new Error(`Unexpected read: ${target.path}`)
  })
  vi.stubGlobal('fetch', fetch)
  const { AuthProvider } = await renderFreshProvider()
  render(
    <AuthProvider>
      <div>schedule-ready</div>
    </AuthProvider>
  )
  await screen.findByRole('heading', { name: 'Set up your company' })
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify company access. Refresh the page to try again.'
  )
  expect(warn).toHaveBeenCalled()
})
