import { test, expect } from './dbFixtures'
import type { APIRequestContext, Page } from './dbFixtures'
import type { BrowserContext } from '@playwright/test'
import {
  AUTH_API as API,
  AUTH_PASSWORD as PASSWORD,
  bootstrapOrg,
  createTestMember,
  masqueradeTokenHeaders,
  signUpUserWithId,
} from './authTestKit'
import { waitForAppLanding } from './browserTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

async function setupMembers(request: APIRequestContext) {
  // The worker mailbox retains confirmation links across database resets.
  const suffix = crypto.randomUUID()
  const [owner, admin, editor] = await Promise.all([
    signUpUserWithId(`ot-owner-${suffix}@capacitylens.dev`, 'Bruce Wayne'),
    signUpUserWithId(`ot-admin-${suffix}@capacitylens.dev`, 'Clark Kent'),
    signUpUserWithId(`ot-editor-${suffix}@capacitylens.dev`, 'Diana Prince'),
  ])
  const companyId = await bootstrapOrg(request, owner.cookie, 'Ownership Studio')
  createTestMember(companyId, admin.email, 'admin')
  createTestMember(companyId, editor.email, 'editor')
  return { owner, admin, editor, companyId }
}

async function selectAdmin(page: Page, adminUserId: string, editorUserId: string): Promise<void> {
  await page.getByTestId('ownership-transfer-nominee').click()
  const content = page.locator('[data-slot="select-content"][data-open]')
  await expect(content.locator(`[role="option"][data-value$="${editorUserId}"]`)).toHaveCount(0)
  await content.locator(`[role="option"][data-value$="${adminUserId}"]`).click()
  await expect(content).toHaveCount(0)
}

async function openTeamAccess(context: BrowserContext, email: string): Promise<Page> {
  const page = await context.newPage()
  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a company' })).toHaveCount(0)
  await waitForAppLanding(page, page.locator('#main'))
  await page.getByRole('link', { name: 'Team & access' }).click()
  return page
}

async function readRoles(
  request: APIRequestContext,
  cookie: string,
  companyId: string,
  userIds: readonly string[]
) {
  const response = await request.get(`${API}/api/v1/companies/${companyId}/members?status=active`, {
    headers: { cookie },
  })
  expect(response.status()).toBe(200)
  const members = (await response.json()).data as Array<{ userId: string; role: string }>
  return userIds.map((userId) => members.find((member) => member.userId === userId)?.role)
}

async function submitTransfer(ownerPage: Page, adminId: string, editorId: string) {
  await ownerPage.getByRole('tab', { name: 'Transfer ownership' }).click()
  await ownerPage.getByTestId('ownership-transfer-open').click()
  const dialog = ownerPage.getByRole('dialog', { name: 'Company ownership' })
  await expect(dialog).toBeVisible()
  await selectAdmin(ownerPage, adminId, editorId)
  await expect(dialog).toContainText('Clark Kent')
  await expect(dialog).toContainText('Admin')
  await ownerPage.getByTestId('ownership-transfer-complete').click()
  await ownerPage.getByLabel('Password').fill(PASSWORD)
  await ownerPage.getByTestId('password-confirmation-submit').click()
}

test('the Owner confirms one immediate handover and both memberships refresh', async ({
  request,
  newObservedContext,
}) => {
  const { owner, admin, editor, companyId } = await setupMembers(request)
  const ownerContext = await newObservedContext({ reducedMotion: 'reduce' })
  const adminContext = await newObservedContext({ reducedMotion: 'reduce' })
  try {
    const ownerPage = await openTeamAccess(ownerContext, owner.email)
    const adminPage = await openTeamAccess(adminContext, admin.email)
    const ownerTab = ownerPage.getByRole('tab', { name: 'Transfer ownership' })
    const adminTab = adminPage.getByRole('tab', { name: 'Transfer ownership' })
    await expect(ownerTab).toBeVisible()
    await expect(adminPage.getByTestId('members-section')).toBeVisible()
    await expect(adminTab).toHaveCount(0)
    await expect(ownerPage.getByTestId('ownership-transfer-card')).toHaveCount(0)
    await expect(adminPage.getByTestId('ownership-transfer-card')).toHaveCount(0)
    const refused = await request.post(`${API}/api/v1/companies/${companyId}/ownership-transfer`, {
      headers: await masqueradeTokenHeaders(request, editor.cookie),
      data: { toUserId: admin.userId },
    })
    expect(refused.status()).toBe(403)

    await submitTransfer(ownerPage, admin.userId, editor.userId)

    await expect
      .poll(() => readRoles(request, owner.cookie, companyId, [admin.userId, owner.userId]))
      .toEqual(['owner', 'admin'])
    await expect(ownerTab).toHaveCount(0)
    await expect(ownerPage.getByRole('tab', { name: 'Members' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    await expect(ownerPage.getByTestId('ownership-transfer-card')).toHaveCount(0)
    await ownerPage.getByRole('link', { name: 'Account', exact: true }).click()
    await expect(ownerPage.getByTestId('current-access')).toContainText('Admin')
    await adminPage.reload()
    await adminTab.click()
    await expect(adminPage.getByTestId('ownership-transfer-card')).toBeVisible()
  } finally {
    await adminContext.close()
    await ownerContext.close()
  }
})

test('an interrupted transfer keeps its warning after the former Owner loses the transfer tab', async ({
  request,
  newObservedContext,
}) => {
  const { owner, admin, editor, companyId } = await setupMembers(request)
  const context = await newObservedContext({ reducedMotion: 'reduce' })
  try {
    const page = await openTeamAccess(context, owner.email)
    await page.route('**/ownership-transfer', async (route) => {
      const response = await route.fetch()
      expect(response.status()).toBe(200)
      await route.abort()
    })
    await submitTransfer(page, admin.userId, editor.userId)
    await expect(page.getByRole('tab', { name: 'Transfer ownership' })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: 'Members' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(await readRoles(request, owner.cookie, companyId, [admin.userId, owner.userId])).toEqual(
      ['owner', 'admin']
    )
    await expect(page.getByText(/The transfer response was interrupted/)).toBeVisible()
  } finally {
    await context.close()
  }
})
