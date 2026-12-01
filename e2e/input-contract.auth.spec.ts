import { test, expect } from './fixtures'
import { AUTH_API, confirmFixtureIdentity } from './authTestKit'

test('sign-in preserves long Unicode credentials and normalizes a maximum-length email', async ({
  page,
  request,
}, testInfo) => {
  const localPart = `bruce.wayne.${Date.now()}-${testInfo.workerIndex}`.padEnd(64, 'b')
  const domain = `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(56)}.test`
  const email = `${localPart}@${domain}`
  const password = '𠀀'.repeat(128)
  expect(new TextEncoder().encode(email)).toHaveLength(254)
  const signUp = await request.post(`${AUTH_API}/api/v1/auth/account`, {
    data: { email, name: 'Bruce Wayne' },
    headers: { 'sec-fetch-site': 'same-origin' },
  })
  expect(signUp.status()).toBe(202)
  // Open sign-up takes no password; the mailed confirmation link sets it.
  await confirmFixtureIdentity(request, email, password)

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  const emailInput = page.getByLabel('Email', { exact: true })
  const passwordInput = page.getByLabel('Password', { exact: true })
  await emailInput.pressSequentially(`  ${email.toUpperCase()}  `)
  expect((await emailInput.inputValue()).trim()).toBe(email.toUpperCase())

  const signInRequests: string[] = []
  page.on('request', (event) => {
    if (event.method() === 'POST' && new URL(event.url()).pathname === '/api/v1/auth/session')
      signInRequests.push(event.url())
  })
  await passwordInput.pressSequentially('x'.repeat(257))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(passwordInput).toHaveValue('x'.repeat(257))
  expect(signInRequests).toEqual([])

  await passwordInput.fill('')
  await passwordInput.pressSequentially(password)
  await expect(passwordInput).toHaveValue(password)
  const response = page.waitForResponse(
    (event) =>
      event.request().method() === 'POST' &&
      new URL(event.url()).pathname === '/api/v1/auth/session'
  )
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  expect((await response).ok()).toBeTruthy()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0)
  expect(signInRequests).toHaveLength(1)
})
