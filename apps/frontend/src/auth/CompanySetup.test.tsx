import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CompanySetup } from './CompanySetup'
import { createRequestLog } from '@/test/fetchRequests'

// Compiling the whole message catalogue can outlast the default 5s timeout.
vi.setConfig({ testTimeout: 30_000 })

afterEach(() => vi.unstubAllGlobals())

/** Stub fetch with fresh replies in order, repeating the last, and record what each call sends. */
function stubFetch(...replies: Array<() => Response>) {
  const requests = createRequestLog()
  let index = 0
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.record(input, init)
    const reply = replies[Math.min(index++, replies.length - 1)]
    if (!reply) throw new Error('Expected a stubbed reply')
    return reply()
  })
  vi.stubGlobal('fetch', fetch)
  return { fetch, requests }
}

async function sentBodies(requests: ReturnType<typeof createRequestLog>): Promise<unknown[]> {
  const sent = await requests.read()
  return sent.map(({ body }) => body)
}

async function chooseOption(trigger: HTMLElement, value: string) {
  const user = userEvent.setup({ delay: null })
  trigger.focus()
  await user.keyboard('{ArrowDown}')
  const option = await waitFor(() => {
    const match = document.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)
    if (!match) throw new Error(`Option with data-value="${value}" not found`)
    return match
  })
  await user.click(option)
}

it('asks for company name and calendar convention and preserves it after a retryable failure', async () => {
  const complete = vi.fn()
  const { requests } = stubFetch(
    () =>
      new Response(JSON.stringify({ errors: [{ message: 'Setup unavailable. Try again.' }] }), {
        status: 503,
      }),
    () => new Response(JSON.stringify({ companyId: 'wayne' }), { status: 201 })
  )
  render(<CompanySetup onCreated={complete} onConflict={async () => false} onSignOut={vi.fn()} />)
  expect(screen.getAllByRole('textbox')).toHaveLength(1)
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Setup unavailable. Try again.')
  expect(screen.getByLabelText('Company name')).toHaveValue('Wayne Enterprises')
  expect(complete).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  await waitFor(() => expect(complete).toHaveBeenCalledOnce())
  expect(await sentBodies(requests)).toContain(
    JSON.stringify({
      name: 'Wayne Enterprises',
      weekStartsOn: 1,
      timeZone: 'Etc/GMT',
      language: 'en',
    })
  )
})

it('reconciles a concurrent winner once and leaves an unconfirmed refusal visible', async () => {
  const reconcile = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  const created = vi.fn()
  const fetch = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          errors: [{ message: 'First company setup is unavailable for this installation.' }],
        }),
        {
          status: 409,
        }
      )
  )
  vi.stubGlobal('fetch', fetch)
  render(<CompanySetup onCreated={created} onConflict={reconcile} onSignOut={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('First company setup is unavailable')
  expect(fetch).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  await waitFor(() => expect(reconcile).toHaveBeenCalledTimes(2))
  expect(created).not.toHaveBeenCalled()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('sends the selected Sunday week and IANA zone', async () => {
  const { fetch, requests } = stubFetch(() =>
    Response.json({ companyId: 'wayne' }, { status: 201 })
  )
  render(<CompanySetup onCreated={vi.fn()} onConflict={async () => false} onSignOut={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Company name'), {
    target: { value: 'Wayne Enterprises' },
  })
  for (const field of ['Week starts on', 'Time zone']) {
    expect(screen.getByLabelText(field)).toHaveAccessibleDescription(
      /can’t edit these in Settings later/
    )
  }
  expect(screen.getByLabelText('Language')).not.toHaveAttribute('aria-describedby')
  await chooseOption(screen.getByLabelText('Week starts on'), '0')
  await chooseOption(screen.getByLabelText('Time zone'), 'America/New_York')
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  await waitFor(() => expect(fetch).toHaveBeenCalled())
  expect(await sentBodies(requests)).toContain(
    JSON.stringify({
      name: 'Wayne Enterprises',
      weekStartsOn: 0,
      timeZone: 'America/New_York',
      language: 'en',
    })
  )
})

it.each([
  ['a name of 101 characters', 'a'.repeat(101), 'This is too long.'],
  ['a name with an emoji', 'Wayne 🚀', 'Remove emoji or special characters.'],
])('explains why it refuses %s', async (_description, name, message) => {
  const { fetch } = stubFetch(() => Response.json({ companyId: 'wayne' }, { status: 201 }))
  render(<CompanySetup onCreated={vi.fn()} onConflict={async () => false} onSignOut={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Company name'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(fetch).not.toHaveBeenCalled()
})

it('accepts 100 astral name characters and refuses 101 without truncating', async () => {
  const { fetch, requests } = stubFetch(() =>
    Response.json({ companyId: 'wayne' }, { status: 201 })
  )
  render(<CompanySetup onCreated={vi.fn()} onConflict={async () => false} onSignOut={vi.fn()} />)
  const name = screen.getByLabelText('Company name')
  expect(name).not.toHaveAttribute('maxlength')
  fireEvent.change(name, { target: { value: '𐐀'.repeat(101) } })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(fetch).not.toHaveBeenCalled()
  fireEvent.change(name, { target: { value: '𐐀'.repeat(100) } })
  fireEvent.click(screen.getByRole('button', { name: 'Create company' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
  expect(await sentBodies(requests)).toContain(
    JSON.stringify({
      name: '𐐀'.repeat(100),
      weekStartsOn: 1,
      timeZone: 'Etc/GMT',
      language: 'en',
    })
  )
})

it('preselects defaultLanguage, re-renders immediately against a real compiled second locale, and submits the chosen language', async () => {
  vi.resetModules()
  const { compilePseudoLocaleI18n } = await import('@/test/pseudoLocaleI18n')
  const compiled = await compilePseudoLocaleI18n()
  vi.doMock('@/i18n', () => compiled.i18n)

  try {
    const { CompanySetup: LocalizedCompanySetup } = await import('./CompanySetup')
    const { fetch, requests } = stubFetch(() =>
      Response.json({ companyId: 'wayne' }, { status: 201 })
    )
    const { rerender } = render(
      <LocalizedCompanySetup
        defaultLanguage={'fr' as never}
        onCreated={vi.fn()}
        onConflict={async () => false}
        onSignOut={vi.fn()}
      />
    )

    const languageSelect = screen.getByLabelText('[fr] Language')
    expect(languageSelect).toHaveTextContent(/français|fr/i)
    expect(screen.getByRole('heading', { name: '[fr] Set up your company' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('fr')

    // Trigger a validation error in French, then switch to English: the visible error re-translates.
    fireEvent.change(screen.getByLabelText('[fr] Company name'), {
      target: { value: 'Wayne 🚀' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[fr] Create company' }))
    expect(screen.getByRole('alert')).toHaveTextContent('[fr] Remove emoji or special characters.')

    await chooseOption(languageSelect, 'en')
    expect(screen.getByRole('heading', { name: 'Set up your company' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Remove emoji or special characters.')
    expect(document.documentElement.lang).toBe('en')

    // A later prop change to defaultLanguage must not override the user's explicit selection.
    rerender(
      <LocalizedCompanySetup
        defaultLanguage={'en' as never}
        onCreated={vi.fn()}
        onConflict={async () => false}
        onSignOut={vi.fn()}
      />
    )
    rerender(
      <LocalizedCompanySetup
        defaultLanguage={'fr' as never}
        onCreated={vi.fn()}
        onConflict={async () => false}
        onSignOut={vi.fn()}
      />
    )
    expect(screen.getByLabelText('Language')).toHaveTextContent('English')
    expect(screen.getByRole('heading', { name: 'Set up your company' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')

    await chooseOption(screen.getByLabelText('Language'), 'fr')
    expect(screen.getByRole('heading', { name: '[fr] Set up your company' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('fr')

    fireEvent.change(screen.getByLabelText('[fr] Company name'), {
      target: { value: 'Wayne Enterprises' },
    })
    fireEvent.click(screen.getByRole('button', { name: '[fr] Create company' }))
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    expect(await sentBodies(requests)).toContain(
      JSON.stringify({
        name: 'Wayne Enterprises',
        weekStartsOn: 1,
        timeZone: 'Etc/GMT',
        language: 'fr',
      })
    )
  } finally {
    vi.doUnmock('@/i18n')
    vi.resetModules()
    document.documentElement.lang = 'en'
    await compiled.cleanup()
  }
})
