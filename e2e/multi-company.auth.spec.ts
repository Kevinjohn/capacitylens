import { expect, test } from './dbFixtures'
import type { Page } from '@playwright/test'
import {
  AUTH_API,
  AUTH_PASSWORD,
  bootstrapOrg,
  createTestMember,
  masqueradeTokenHeaders,
  printTestInvitation,
  signUpUser,
} from './authTestKit'
import { selectShadOption, waitForAppLanding } from './browserTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

const STAMP = Date.now()

async function signIn(page: Page, email: string) {
  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(AUTH_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
}

test.describe('multi-company support', () => {
  test('an Owner creates a second company, switches in the sidebar, and keeps the selection across reloads', async ({
    page,
    request,
  }) => {
    const owner = await signUpUser(`multi-owner-${STAMP}@capacitylens.dev`, 'Bruce Wayne')
    const companyA = await bootstrapOrg(request, owner.cookie, `Alpha Studio ${STAMP}`)

    // With only one active membership, the sidebar company switcher stays hidden.
    await signIn(page, owner.email)
    await expect(page.getByTestId('company-switcher')).toHaveCount(0)

    // Create a second company through POST /api/v1/companies.
    const headers = await masqueradeTokenHeaders(request, owner.cookie)
    const created = await request.post(`${AUTH_API}/api/v1/companies`, {
      headers,
      data: { name: `Beta Agency ${STAMP}` },
    })
    expect(created.status()).toBe(201)
    const { data: companyB } = (await created.json()) as { data: { id: string; name: string } }
    expect(companyB.id).not.toBe(companyA)

    // Reload to pick up the second membership; switcher now appears in the sidebar header.
    await page.reload()
    await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
    const switcher = page.getByTestId('company-switcher')
    await expect(switcher).toBeVisible()
    await expect(switcher).toContainText(`Alpha Studio ${STAMP}`)

    // Switch to Beta Agency and verify persistence in localStorage and across reload.
    await selectShadOption(switcher, companyB.id)
    await expect(switcher).toContainText(`Beta Agency ${STAMP}`)
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('capacitylens/lastCompanyId')))
      .toBe(companyB.id)

    await page.reload()
    await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
    await expect(page.getByTestId('company-switcher')).toContainText(`Beta Agency ${STAMP}`)

    // Verify masquerade hides the company switcher while viewing as a member of Company A.
    const viewer = await signUpUser(`multi-viewer-${STAMP}@capacitylens.dev`, 'Tim Drake')
    createTestMember(companyA, viewer.email, 'viewer')
    await selectShadOption(page.getByTestId('company-switcher'), companyA)
    await expect(page.getByTestId('company-switcher')).toContainText(`Alpha Studio ${STAMP}`)

    await page.getByRole('link', { name: 'Team & access' }).click()
    const viewerRow = page.getByTestId('member-row').filter({ hasText: viewer.email })
    await viewerRow.getByTestId('member-masquerade').click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'View as member' }).click()

    await expect(page.getByTestId('masquerade-banner')).toBeVisible()
    await expect(page.getByTestId('company-switcher')).toHaveCount(0)

    await page.getByTestId('masquerade-banner').getByRole('button', { name: 'End now' }).click()
    await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
    await expect(page.getByTestId('company-switcher')).toBeVisible()
  })

  test('admission queues stay isolated between two independent companies', async ({
    page,
    request,
    newObservedContext,
  }) => {
    test.setTimeout(60_000)
    const ownerA = await signUpUser(`iso-owner-a-${STAMP}@capacitylens.dev`, 'Alice Alpha')
    const ownerB = await signUpUser(`iso-owner-b-${STAMP}@capacitylens.dev`, 'Bob Beta')
    const companyA = await bootstrapOrg(request, ownerA.cookie, `Isolation Alpha ${STAMP}`)

    const headersA = await masqueradeTokenHeaders(request, ownerA.cookie)
    const created = await request.post(`${AUTH_API}/api/v1/companies`, {
      headers: headersA,
      data: { name: `Isolation Beta ${STAMP}` },
    })
    expect(created.status()).toBe(201)
    const { data: companyB } = (await created.json()) as { data: { id: string } }
    createTestMember(companyB.id, ownerB.email, 'admin')

    // Invite Carol specifically to Company A and have her request admission.
    const carolEmail = `iso-carol-${STAMP}@capacitylens.dev`
    await page.goto(printTestInvitation(carolEmail, 'editor', companyA))
    await expect(page.getByTestId('invite-role')).toHaveText('Editor')
    await page.getByTestId('invite-name').fill('Carol Danvers')
    await page.getByTestId('invite-password').fill(AUTH_PASSWORD)
    await page.getByTestId('invite-submit').click()
    await page.getByTestId('access-request-admission').click()
    await expect(page.getByTestId('access-admission')).toContainText(
      'An Owner or Admin will approve your access'
    )

    // Company B's Admin does not see Carol in Company B's Waiting for approval queue.
    const bobContext = await newObservedContext({ reducedMotion: 'reduce' })
    try {
      const bobPage = await bobContext.newPage()
      await signIn(bobPage, ownerB.email)
      await bobPage.getByRole('link', { name: 'Team & access' }).click()
      await bobPage.getByRole('tab', { name: 'Waiting for approval', exact: true }).click()
      await expect(bobPage.getByText('Nobody is waiting for approval.')).toBeVisible()
      await expect(
        bobPage.getByTestId('admission-request').filter({ hasText: carolEmail })
      ).toHaveCount(0)
    } finally {
      await bobContext.close()
    }

    // Company A's Owner sees Carol in Company A's queue and approves her.
    const aliceContext = await newObservedContext({ reducedMotion: 'reduce' })
    try {
      const alicePage = await aliceContext.newPage()
      await signIn(alicePage, ownerA.email)
      await alicePage.getByRole('link', { name: 'Team & access' }).click()
      await alicePage.getByRole('tab', { name: 'Waiting for approval', exact: true }).click()
      const waiting = alicePage.getByTestId('admission-request').filter({ hasText: carolEmail })
      await expect(waiting).toBeVisible()
      await waiting.getByTestId('admission-approve').click()
      await expect(waiting).toHaveCount(0)
    } finally {
      await aliceContext.close()
    }
  })
})
