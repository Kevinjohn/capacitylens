import { test, expect } from './dbFixtures'
import {
  AUTH_API as API,
  AUTH_PASSWORD as PASSWORD,
  printTestResetLink,
  signUpUser,
} from './authTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

// The operator command prints the reset link that would otherwise be emailed. The browser journey
// is the same: the link works without a session, a consumed link explains how to recover, the new
// password signs in and the old one stops working.

const NEW_PASSWORD = 'Q7!vN2#r'

test('a reset link sets a new password once and retires the old one', async ({ page, request }) => {
  const email = `reset-${Date.now()}@capacitylens.dev`
  await signUpUser(email, 'Barbara Gordon')
  const resetPath = printTestResetLink(email)

  await page.goto(resetPath)
  await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible()
  await page.getByTestId('reset-new-password').fill(NEW_PASSWORD.slice(0, -1))
  await page.getByTestId('reset-confirm-password').fill(NEW_PASSWORD.slice(0, -1))
  await page.getByTestId('reset-submit').click()
  await expect(page.getByText('The password must be at least 8 characters.')).toBeVisible()
  await page.getByTestId('reset-new-password').fill(NEW_PASSWORD)
  await page.getByTestId('reset-confirm-password').fill(NEW_PASSWORD)
  await page.getByTestId('reset-submit').click()
  await expect(page.getByTestId('reset-success')).toBeVisible()

  // The URL remains on the reset route after success. Reloading it reopens the consumed link as a
  // real visitor would: the page checks the link first and explains it is spent before any typing.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible()
  await expect(page.getByTestId('reset-invalid')).toHaveText(
    'This reset link is invalid, already used, or expired. Request a new one from the sign-in page.'
  )
  await expect(page.getByTestId('reset-new-password')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/')

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  // The new identity has no company yet, so a signed-in session lands on an access screen naming it.
  const accessScreen = page.locator('main[data-testid^="access-"]')
  await expect(accessScreen).toBeVisible()
  await expect(accessScreen).toContainText(email)

  const headers = { 'sec-fetch-site': 'same-origin' }
  const oldSignIn = await request.post(`${API}/api/v1/auth/session`, {
    headers,
    data: { email, password: PASSWORD },
  })
  expect(oldSignIn.status()).toBe(401)
})
