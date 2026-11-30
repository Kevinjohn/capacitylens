import { test, expect } from './fixtures'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

// Invitations are emailed, and the E2E servers have no mail transport, so the emailed journey is
// covered by the server functional tests. The bootstrap link in first-company.auth.spec exercises
// the same acceptance page against a real server.
test.describe('invitation page', () => {
  test('an unknown link explains that the invitation is invalid', async ({ page }) => {
    const previewUrl = '**/api/v1/invitations/preview'
    await page.route(previewUrl, (route) => route.fallback())
    const preview = page.waitForRequest(previewUrl)
    const link = '/invitation#token=not-a-real-invitation'
    await page.goto(link)
    const request = await preview
    expect(request.method()).toBe('POST')
    expect(request.postDataJSON()).toEqual({ token: 'not-a-real-invitation' })
    await expect(page).toHaveURL(/\/invitation$/)
    await expect(page.getByRole('heading', { name: 'Accept invite' })).toBeVisible()
    await expect(page.getByTestId('invite-error')).toContainText(
      'This invitation is invalid or has expired'
    )
    await expect(page.getByTestId('invite-password')).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('invite-error')).toContainText(
      'Reopen the original invitation from your email or the setup link you were given.'
    )
    const reloadedAt = await page.evaluate(() => performance.timeOrigin)
    const reopened = page.waitForRequest(previewUrl)
    await page.evaluate((href) => window.location.assign(href), link)
    expect((await reopened).postDataJSON()).toEqual({ token: 'not-a-real-invitation' })
    await expect(page.getByTestId('invite-error')).toContainText(
      'This invitation is invalid or has expired'
    )
    await expect(page).toHaveURL(/\/invitation$/)
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(reloadedAt)
  })

  test('a second invitation in the same document replaces the draft and sends only its bearer', async ({
    page,
  }) => {
    const previews: unknown[] = []
    const acceptances: unknown[] = []
    await page.route('**/api/v1/invitations/preview', (route) => {
      const body: unknown = route.request().postDataJSON()
      previews.push(body)
      return route.fulfill({
        json: {
          data: {
            companyName: 'Wayne Enterprises',
            role: 'editor',
            email:
              previews.length === 1 ? 'clark.kent@wayne.example' : 'diana.prince@wayne.example',
          },
        },
      })
    })
    await page.route('**/api/v1/invitations/acceptance', (route) => {
      acceptances.push(route.request().postDataJSON())
      return route.fulfill({ status: 502 })
    })

    await page.goto('/invitation#token=clark-invite-fixture')
    await expect(page.getByText(/clark\.kent@wayne\.example/)).toBeVisible()
    const openedAt = await page.evaluate(() => performance.timeOrigin)
    await page.getByTestId('invite-name').fill('Clark Kent')
    await page.getByTestId('invite-password').fill('bulletproof-glasses-2026')
    await page.evaluate(() => window.location.assign('/invitation#token=diana-invite-fixture'))
    await expect(page).toHaveURL(/\/invitation$/)
    await expect(page.getByText(/diana\.prince@wayne\.example/)).toBeVisible()
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(openedAt)
    await expect(page.getByTestId('invite-name')).toHaveValue('')
    await expect(page.getByTestId('invite-password')).toHaveValue('')
    await page.getByTestId('invite-name').fill('Diana Prince')
    await page.getByTestId('invite-password').fill('lasso-of-truth-2026')
    await page.getByTestId('invite-submit').click()
    await expect(page.getByTestId('invite-uncertain')).toBeVisible()
    expect(previews).toEqual([{ token: 'clark-invite-fixture' }, { token: 'diana-invite-fixture' }])
    expect(acceptances).toEqual([
      { name: 'Diana Prince', password: 'lasso-of-truth-2026', token: 'diana-invite-fixture' },
    ])
  })

  test('a late acceptance reply leaves the newer invitation open', async ({ page }) => {
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/api/v1/invitations/preview', (route) =>
      route.fulfill({
        json: { data: { email: 'diana.prince@wayne.example', role: 'editor' } },
      })
    )
    const acceptanceUrl = '**/api/v1/invitations/acceptance'
    await page.route(acceptanceUrl, async (route) => {
      await held
      return route.fulfill({
        status: 202,
        contentType: 'application/json',
        json: { data: { accepted: true, signInRequired: true } },
      })
    })

    try {
      await page.goto('/invitation#token=old-invite-fixture')
      await page.getByTestId('invite-name').fill('Diana Prince')
      await page.getByTestId('invite-password').fill('lasso-of-truth-2026')
      const sent = page.waitForRequest(acceptanceUrl)
      await page.getByTestId('invite-submit').click()
      await sent

      await page.evaluate(() => window.location.assign('/invitation#token=new-invite-fixture'))
      await expect(page.getByTestId('invite-name')).toHaveValue('')
      const answered = page.waitForResponse(acceptanceUrl)
      release()
      const response = await answered
      await response.finished()
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      )
      await expect(page).toHaveURL(/\/invitation$/)
      await expect(page.getByTestId('invite-submit')).toBeEnabled()
    } finally {
      release()
    }
  })

  test('a maximum-length address wraps within a narrow invitation page', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 1000 })
    const email = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(57)}.test`
    await page.route('**/api/v1/invitations/preview', (route) =>
      route.fulfill({
        json: {
          data: { companyId: 'a-studio', companyName: 'Wayne Enterprises', role: 'editor', email },
        },
      })
    )
    await page.goto('/invitation#token=long-address-layout')
    await expect(page.getByTestId('invite-role')).toHaveText('Editor')
    await expect(page.getByText(email)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  })
})
