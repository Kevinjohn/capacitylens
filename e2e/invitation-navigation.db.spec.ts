import { test, expect } from './dbFixtures'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

test.describe('invitation fragment navigation', { tag: '@engine' }, () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies()
  })

  test('a second invitation in the same document replaces the draft and sends only its bearer', async ({
    page,
  }) => {
    const original = '/invitation#token=clark-invite-fixture'
    const previews: unknown[] = []
    const acceptances: unknown[] = []
    await page.route('**/api/v1/invitations/preview', (route) => {
      const body = route.request().postDataJSON() as { token: string }
      previews.push(body)
      return route.fulfill({
        json: {
          data: {
            companyName: 'Wayne Enterprises',
            role: 'editor',
            email:
              body.token === 'clark-invite-fixture'
                ? 'clark.kent@wayne.example'
                : 'diana.prince@wayne.example',
          },
        },
      })
    })
    await page.route('**/api/v1/invitations/acceptance', (route) => {
      acceptances.push(route.request().postDataJSON())
      return route.fulfill({ status: 502 })
    })

    await page.goto(original)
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

    await page.reload()
    await expect(page.getByTestId('invite-error')).toContainText(
      'Reopen the original invitation from your email or the setup link you were given.'
    )
    const reloadedAt = await page.evaluate(() => performance.timeOrigin)
    await page.evaluate((href) => window.location.assign(href), original)
    await expect(page.getByText(/clark\.kent@wayne\.example/)).toBeVisible()
    await expect(page).toHaveURL(/\/invitation$/)
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(reloadedAt)
    expect(previews).toEqual([
      { token: 'clark-invite-fixture' },
      { token: 'diana-invite-fixture' },
      { token: 'clark-invite-fixture' },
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
})
