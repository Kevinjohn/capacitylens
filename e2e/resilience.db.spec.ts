import { test, expect } from './dbFixtures'
import { API, serverState, requireStateRows } from './serverTestState'
import { failRequestsUntilReleased } from './failRequestsUntilReleased'
import { freezeBrowserDate, isPlanningMutation, openApp, waitForAppLanding } from './browserTestKit'

test.describe('database-backed resilience', () => {
  test('an initial planning read failure prevents a write until reload recovers the real server data', async ({
    page,
    request,
  }) => {
    const stateFailure = await failRequestsUntilReleased(
      page,
      /\/api\/v1\/companies\/[^/]+\/planning(\?|$)/,
      {
        status: 503,
        body: { errors: [{ code: 'E_TEST_OUTAGE', message: 'Temporary test outage' }] },
      }
    )

    await freezeBrowserDate(page)
    await page.goto('/')

    await expect(page.getByRole('alert')).toContainText(
      'The schedule couldn’t be loaded from the server'
    )
    expect(stateFailure.attempts()).toBeGreaterThan(0)
    await expect(page.getByText('Bruce Wayne')).toHaveCount(0)

    await page.getByRole('link', { name: 'Clients' }).click()
    await page.getByRole('button', { name: 'Add client' }).click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Outage Client')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(
      page.getByRole('dialog', { name: 'Add client' }).getByText('No active company is selected.')
    ).toBeVisible()
    expect(
      requireStateRows(await serverState(request), 'clients').some(
        ({ name }) => name === 'Outage Client'
      )
    ).toBe(false)

    stateFailure.release()
    await page.goto('/')
    await waitForAppLanding(page, page.locator('#main'))
    await expect(page.getByText('Bruce Wayne')).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
  test('an unconfirmed typed save is not replayed and a deliberate retry persists exactly once', async ({
    page,
    request,
  }) => {
    await openApp(page, '/clients')
    const clientPosts: string[] = []
    page.on('request', (browserRequest) => {
      if (isPlanningMutation(browserRequest, 'catalogue.create', 'clients'))
        clientPosts.push(new URL(browserRequest.url()).pathname)
    })
    const clientFailure = await failRequestsUntilReleased(
      page,
      '**/api/v1/companies/*/planning/mutations',
      {
        status: 503,
        body: { errors: [{ code: 'E_TEST_OUTAGE', message: 'Temporary test outage' }] },
      },
      (request) => isPlanningMutation(request, 'catalogue.create', 'clients')
    )

    await page.getByRole('button', { name: 'Add client' }).click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Retry Recovery Co')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect.poll(clientFailure.attempts).toBe(1)
    expect(clientPosts).toHaveLength(1)
    await expect(
      page
        .getByRole('dialog', { name: 'Add client' })
        .getByText(/couldn’t confirm that your last schedule change was saved/)
    ).toBeVisible()
    expect(
      requireStateRows(await serverState(request), 'clients').filter(
        ({ name }) => name === 'Retry Recovery Co'
      )
    ).toHaveLength(0)

    clientFailure.release()
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page
      .getByRole('dialog', { name: 'Add client' })
      .getByRole('button', { name: 'Save' })
      .click()
    // The unconfirmed save was refetched, not replayed; this second Save is the person's own retry.
    await expect
      .poll(
        async () =>
          requireStateRows(await serverState(request), 'clients').filter(
            ({ name }) => name === 'Retry Recovery Co'
          ).length
      )
      .toBe(1)
    expect(clientPosts).toHaveLength(2)

    await openApp(page, '/clients')
    await expect(
      page.getByTestId('client-row').filter({ hasText: 'Retry Recovery Co' })
    ).toHaveCount(1)
  })
  test('a stale concurrent edit is rejected, explained, and replaced by server truth', async ({
    page,
    request,
    newObservedContext,
  }) => {
    await openApp(page, '/clients')
    const secondContext = await newObservedContext({ baseURL: new URL(page.url()).origin })
    const secondSignIn = await secondContext.request.post(`${API}/api/v1/auth/session`, {
      data: { email: 'admin@admin.admin', password: 'auth-e2e-password-2026' },
      headers: { 'sec-fetch-site': 'same-origin' },
    })
    expect(secondSignIn.status()).toBe(200)
    const secondPage = await secondContext.newPage()
    await openApp(secondPage, '/clients')

    const firstRow = page.getByTestId('client-row').filter({ hasText: 'Queen Consolidated' })
    const secondRow = secondPage.getByTestId('client-row').filter({ hasText: 'Queen Consolidated' })
    await firstRow.getByRole('button', { name: /^Edit / }).click()
    await secondRow.getByRole('button', { name: /^Edit / }).click()

    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: 'Name', exact: true })
      .fill('First Editor Co')
    await secondPage
      .getByRole('dialog')
      .getByRole('textbox', { name: 'Name', exact: true })
      .fill('Stale Second Editor Co')

    await page.getByRole('button', { name: 'Save' }).click()
    await expect
      .poll(
        async () =>
          requireStateRows(await serverState(request), 'clients').find(({ id }) => id === 'c-acme')
            ?.name
      )
      .toBe('First Editor Co')

    // With SSE active, the second tab refreshes in the background and its open edit dialog catches
    // the stale row before submission, revealing server truth once dismissed.
    await secondPage.getByRole('button', { name: 'Save' }).click()
    await expect(
      secondPage
        .getByRole('dialog', { name: 'Edit client' })
        .getByText(/changed (while you were editing|since it was opened)/i)
    ).toBeVisible()
    await secondPage
      .getByRole('dialog', { name: 'Edit client' })
      .getByRole('button', { name: 'Cancel' })
      .click()
    await expect(
      secondPage.getByTestId('client-row').filter({ hasText: 'First Editor Co' })
    ).toBeVisible()
    await expect(
      secondPage.getByTestId('client-row').filter({ hasText: 'Stale Second Editor Co' })
    ).toHaveCount(0)

    // Without SSE (or when a write races ahead of SSE), the server's per-row `expectedUpdatedAt`
    // check refuses the stale write with 409 E_RECORD_CHANGED and the client refreshes server truth.
    const thirdPage = await secondContext.newPage()
    await thirdPage.route('**/api/v1/companies/*/planning/events', (route) => route.abort())
    await openApp(thirdPage, '/clients')
    await page
      .getByTestId('client-row')
      .filter({ hasText: 'First Editor Co' })
      .getByRole('button', { name: /^Edit / })
      .click()
    await thirdPage
      .getByTestId('client-row')
      .filter({ hasText: 'First Editor Co' })
      .getByRole('button', { name: /^Edit / })
      .click()

    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: 'Name', exact: true })
      .fill('Server Truth Co')
    await thirdPage
      .getByRole('dialog')
      .getByRole('textbox', { name: 'Name', exact: true })
      .fill('Raced Stale Co')

    await page.getByRole('button', { name: 'Save' }).click()
    await expect
      .poll(
        async () =>
          requireStateRows(await serverState(request), 'clients').find(({ id }) => id === 'c-acme')
            ?.name
      )
      .toBe('Server Truth Co')

    const conflictResponse = thirdPage.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes('/planning/mutations') &&
        res.status() === 409
    )
    await thirdPage.getByRole('button', { name: 'Save' }).click()
    await conflictResponse
    await expect(
      thirdPage
        .getByRole('dialog', { name: 'Edit client' })
        .getByText('The record changed since it was opened.')
    ).toBeVisible()
    await thirdPage
      .getByRole('dialog', { name: 'Edit client' })
      .getByRole('button', { name: 'Cancel' })
      .click()
    await expect(
      thirdPage.getByTestId('client-row').filter({ hasText: 'Server Truth Co' })
    ).toBeVisible()
    await expect(
      thirdPage.getByTestId('client-row').filter({ hasText: 'Raced Stale Co' })
    ).toHaveCount(0)

    expect(
      requireStateRows(await serverState(request), 'clients').find(({ id }) => id === 'c-acme')
        ?.name
    ).toBe('Server Truth Co')
    await secondContext.close()
  })
})
