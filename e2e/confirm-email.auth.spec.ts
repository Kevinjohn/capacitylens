import { test, expect } from './dbFixtures'
import { AUTH_API as API, readMailedConfirmationLink } from './authTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

// Sign-up chooses no password: the mailed confirmation link opens the page that sets it. The token
// travels in the fragment, so the browser reads it and the server never sees it in a request line.

const PASSWORD = 'K3!mP8#w'

test('a mailed confirmation link opens the page, sets the password once and is then spent', async ({
  page,
  request,
}) => {
  const email = `confirm-${Date.now()}@capacitylens.dev`
  const headers = { 'sec-fetch-site': 'same-origin' }
  const signUp = await request.post(`${API}/api/v1/auth/account`, {
    data: { email, name: 'Kara Danvers' },
    headers,
  })
  expect(signUp.status()).toBe(202)

  const link = new URL(await readMailedConfirmationLink(email))
  expect(link.pathname).toBe('/verify-email')
  expect(link.search).toBe('')
  expect(link.hash).toMatch(/^#token=/)
  await page.goto(`${link.pathname}${link.hash}`)
  await expect(page.getByRole('heading', { name: 'Confirm email address' })).toBeVisible()
  await page.getByTestId('verify-password').fill(PASSWORD)
  await page.getByTestId('verify-submit').click()
  await expect(page.getByTestId('verify-success')).toHaveText(
    'Your email address is confirmed. Sign in with the password you chose.'
  )
  await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/')

  // Reloading the link opens it again as a real visitor would (a second goto to the same URL only
  // moves within the page): the page checks it first and shows it spent before any typing.
  await page.reload()
  await expect(page.getByTestId('verify-invalid')).toBeVisible()
  await expect(page.getByTestId('verify-password')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/')

  const signIn = await request.post(`${API}/api/v1/auth/session`, {
    headers,
    data: { email, password: PASSWORD },
  })
  expect(signIn.ok(), `sign in ${email}: ${await signIn.text()}`).toBe(true)
})
