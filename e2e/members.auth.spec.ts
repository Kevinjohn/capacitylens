import { test, expect } from './dbFixtures'
import type { APIRequestContext, Page } from './dbFixtures'
import type { BrowserContext } from '@playwright/test'
import {
  AUTH_API as API,
  AUTH_PASSWORD as PASSWORD,
  bootstrapOrg,
  signUpUser as signUp,
  signUpUserWithId,
  createTestMember,
  masqueradeTokenHeaders,
  signInUser,
} from './authTestKit'
import { waitForAppLanding, selectShadOption } from './browserTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

// This spec exercises owner and admin member management against the password-mode auth server. Owner A
// creates the first company and seeds admin B plus editor C in the disposable database. As B, it changes C's
// role, creates and revokes an invite, and verifies that owners cannot be assigned or changed, that
// nobody changes their own membership, and that members cannot be read across companies. Owner A then
// suspends and restores C from the gear menu, then signs C out everywhere. Ownership transfer remains covered by e2e/ownership-transfer.auth.spec.ts.
const STAMP = Date.now()
const OWNER = `m-owner-${STAMP}@capacitylens.dev`
const ADMIN = `m-admin-${STAMP}@capacitylens.dev`
const EDITOR = `m-editor-${STAMP}@capacitylens.dev`

async function setupMembersApi(request: APIRequestContext) {
  const [owner, admin, editor] = await Promise.all([
    signUpUserWithId(OWNER),
    signUp(ADMIN),
    signUpUserWithId(EDITOR),
  ])
  const companyId = await bootstrapOrg(request, owner.cookie, `Members Studio ${STAMP}`)
  for (const [who, role] of [
    [admin, 'admin'],
    [editor, 'editor'],
  ] as const) {
    createTestMember(companyId, who.email, role)
  }
  const grant = await request.patch(
    `${API}/api/v1/companies/${companyId}/members/${editor.userId}`,
    {
      headers: await masqueradeTokenHeaders(request, admin.cookie),
      data: { role: 'owner' },
    }
  )
  expect(grant.status()).toBe(400)
  const touchOwner = await request.patch(
    `${API}/api/v1/companies/${companyId}/members/${owner.userId}`,
    {
      headers: await masqueradeTokenHeaders(request, admin.cookie),
      data: { role: 'editor' },
    }
  )
  expect(touchOwner.status()).toBe(403)
  // Only the current Owner can confirm the atomic handover, covered by ownership-transfer.auth.spec.
  const adminTransfer = await request.post(
    `${API}/api/v1/companies/${companyId}/ownership-transfer`,
    {
      headers: await masqueradeTokenHeaders(request, admin.cookie),
      data: { toUserId: editor.userId },
    }
  )
  expect(adminTransfer.status()).toBe(403)
  const selfSuspend = await request.patch(
    `${API}/api/v1/companies/${companyId}/members/${owner.userId}/status`,
    {
      headers: await masqueradeTokenHeaders(request, owner.cookie),
      data: { status: 'suspended' },
    }
  )
  expect(selfSuspend.status()).toBe(403)
  const selfRole = await request.patch(
    `${API}/api/v1/companies/${companyId}/members/${owner.userId}`,
    {
      headers: await masqueradeTokenHeaders(request, owner.cookie),
      data: { role: 'editor' },
    }
  )
  expect(selfRole.status()).toBe(403)
  const crossCompany = await request.get(
    `${API}/api/v1/companies/some-other-company-${STAMP}/members`,
    {
      headers: { cookie: admin.cookie },
    }
  )
  expect(crossCompany.status()).toBe(403)
  return { owner, admin, editor, companyId }
}

/**
 * Without mail delivery the server returns a one-time copyable acceptance link in the response so
 * the manager can copy and share it manually; closing the dialog clears it from view.
 * The E2E server has mail configured, so the fallback response shape is verified here while the
 * functional suite exercises the live unconfigured-mail issuance, rotation and acceptance path.
 */
async function showCopyableInviteWithoutMail(page: Page): Promise<void> {
  const manualEmail = `m-viewer-${STAMP}@capacitylens.dev`
  const manualUrl = `${new URL(page.url()).origin}/invitation#token=manual-fallback-token`
  await page.route('**/api/v1/invitations', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 201,
          json: {
            data: {
              id: 9999,
              role: 'viewer',
              preauthEmail: manualEmail,
              expiresAt: '2026-10-08T00:00:00.000Z',
              createdAt: '2026-10-01T00:00:00.000Z',
              emailed: false,
              inviteUrl: manualUrl,
            },
          },
        })
      : route.fallback()
  )
  await page.getByTestId('invite-open').click()
  const dialog = page.getByRole('dialog', { name: 'Invite someone' })
  await selectShadOption(dialog.getByTestId('invite-role'), 'viewer')
  await dialog.getByTestId('invite-preauth').fill(manualEmail)
  await dialog.getByTestId('invite-submit').click()
  const linkDialog = page.getByRole('dialog', { name: 'Copy invitation link' })
  await expect(linkDialog).toBeVisible()
  await expect(linkDialog.getByTestId('invite-link-input')).toHaveValue(manualUrl)
  await linkDialog.getByTestId('invite-link-done').click()
  await expect(linkDialog).toHaveCount(0)
  await page.unroute('**/api/v1/invitations')
}

async function manageAdminMembers(
  page: Page,
  request: APIRequestContext,
  scenario: Awaited<ReturnType<typeof setupMembersApi>>
) {
  const { admin, editor, companyId } = scenario
  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(ADMIN)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a company' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'How CapacityLens works' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Schedule' })).toBeVisible()
  await page.getByRole('button', { name: 'Got it' }).click()
  await expect(page.getByTestId('getting-started')).toBeVisible()
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await expect(page.getByTestId('current-access')).toContainText('Admin')
  await expect(page.getByText('View the schedule')).toHaveCount(0)
  await page.getByTestId('permissions-toggle').click()
  await expect(page.getByText('View the schedule')).toBeVisible()
  await page.getByTestId('permissions-toggle').click()
  await page.getByRole('link', { name: 'Team & access' }).click()
  await expect(page.getByRole('heading', { name: 'Members', exact: true })).toBeVisible()
  const rows = page.getByTestId('member-row')
  await expect(rows).toHaveCount(3)
  await expect(page.getByText(OWNER)).toBeVisible()
  await expect(page.getByText(EDITOR)).toBeVisible()
  await expect(page.locator('[data-testid="invite-role"] option[value="owner"]')).toHaveCount(0)
  await expect(page.getByTestId('member-make-owner')).toHaveCount(0)
  const editorRow = rows.filter({ hasText: EDITOR })
  const desktop = page.viewportSize()!
  await page.evaluate(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
  await page.setViewportSize({ width: 320, height: 680 })
  await expect
    .poll(() =>
      editorRow
        .getByTestId('member-menu')
        .evaluate((element) => element.getBoundingClientRect().right)
    )
    .toBeLessThanOrEqual(320)
  await page.setViewportSize(desktop)
  for (const action of ['member-menu', 'member-resource-menu']) {
    const trigger = editorRow.getByTestId(action)
    for (const dismissal of ['Escape', 'Close']) {
      await trigger.click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      if (dismissal === 'Escape') await page.keyboard.press('Escape')
      else await dialog.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(dialog).toHaveCount(0)
      await expect(trigger).toBeFocused()
    }
  }
  await editorRow.getByTestId('member-edit').click()
  await selectShadOption(
    page.getByRole('dialog').getByTestId('member-role-select').getByRole('combobox'),
    'viewer'
  )
  await expect(page.getByRole('dialog')).toContainText(EDITOR)
  await expect(page.getByRole('dialog')).toContainText('Read-only schedule access')
  await page.getByRole('dialog').getByTestId('member-role-save').click()
  await expect
    .poll(async () => {
      const res = await request.get(`${API}/api/v1/companies/${companyId}/members?status=active`, {
        headers: { cookie: admin.cookie },
      })
      const members = (await res.json()).data as Array<{ userId: string; role: string }>
      return members.find((member) => member.userId === editor.userId)?.role
    })
    .toBe('viewer')
  await showCopyableInviteWithoutMail(page)
  await editorRow.getByTestId('member-edit').click()
  await selectShadOption(
    page.getByRole('dialog').getByTestId('member-role-select').getByRole('combobox'),
    'editor'
  )
  await page.getByRole('dialog').getByTestId('member-role-save').click()
}

// Ownership changes require the transfer ceremony; ordinary member-row actions cannot grant or remove ownership.
async function assertOwnershipIsNotAMemberRowAction(
  ownerContext: BrowserContext,
  ownerPage: Page,
  request: APIRequestContext,
  owner: { cookie: string },
  editor: { userId: string },
  companyId: string
) {
  await expect(ownerPage.getByTestId('member-make-owner')).toHaveCount(0)
  const retired = await request.post(`${API}/api/v1/companies/${companyId}/transfer-ownership`, {
    headers: await masqueradeTokenHeaders(request, owner.cookie),
    data: { toUserId: editor.userId },
  })
  expect(retired.status()).toBe(404)
  await ownerContext.close()
}

/** The Owner signs the editor out everywhere; the editor's next request needs a new sign-in. */
async function signEditorOutEverywhere(
  ownerPage: Page,
  request: APIRequestContext,
  editor: { cookie: string },
  expectedNotice = 'Member signed out everywhere.'
) {
  const readEditorSession = async () =>
    (
      await request.get(`${API}/api/v1/auth/me`, {
        headers: { 'cookie': editor.cookie, 'sec-fetch-site': 'same-origin' },
      })
    ).status()
  expect(await readEditorSession()).toBe(200)
  const target = ownerPage.getByTestId('member-row').filter({ hasText: EDITOR })
  await target.getByTestId('member-menu').click()
  await ownerPage.getByTestId('member-revoke-sessions').click()
  const confirmation = ownerPage.getByRole('alertdialog')
  await expect(confirmation).toContainText(EDITOR)
  await confirmation.getByRole('button', { name: 'Sign out everywhere' }).click()
  await expect(ownerPage.getByText(expectedNotice, { exact: true })).toBeVisible()
  expect(await readEditorSession()).toBe(401)
  await expect(ownerPage.getByRole('tab', { name: 'Transfer ownership' })).toBeVisible()
}

async function manageOwnerMembers(
  newObservedContext: (options?: { reducedMotion?: 'reduce' }) => Promise<BrowserContext>,
  request: APIRequestContext,
  scenario: Awaited<ReturnType<typeof setupMembersApi>>
) {
  const { owner, editor, companyId } = scenario
  const ownerContext = await newObservedContext({ reducedMotion: 'reduce' })
  const ownerPage = await ownerContext.newPage()
  await ownerPage.goto('/')
  await ownerPage.getByRole('heading', { name: 'Sign in' }).waitFor()
  await ownerPage.getByLabel('Email').fill(OWNER)
  await ownerPage.getByLabel('Password').fill(PASSWORD)
  await ownerPage.getByRole('button', { name: 'Sign in' }).click()
  await expect(ownerPage.getByRole('heading', { name: 'Choose a company' })).toHaveCount(0)
  await waitForAppLanding(ownerPage, ownerPage.locator('#main'))
  await ownerPage.getByRole('link', { name: 'Team & access' }).click()
  await expect(ownerPage.getByRole('tab', { name: 'Transfer ownership' })).toBeVisible()
  const activeTarget = ownerPage
    .getByTestId('members-table')
    .getByTestId('member-row')
    .filter({ hasText: EDITOR })
  await activeTarget.getByTestId('member-menu').click()
  await ownerPage.getByTestId('member-suspend').click()
  await expect(
    ownerPage.getByRole('alertdialog').getByRole('button', { name: 'Cancel' })
  ).toBeFocused()
  await ownerPage.getByRole('alertdialog').getByRole('button', { name: 'Suspend' }).click()
  await expect(activeTarget).toHaveCount(0)
  const suspendedView = ownerPage.getByRole('tab', { name: 'Suspended', exact: true })
  await suspendedView.click()
  await expect(suspendedView).toHaveAttribute('aria-selected', 'true')
  await expect(suspendedView).toBeFocused()
  const suspendedTarget = ownerPage
    .getByTestId('suspended-members-table')
    .getByTestId('member-row')
    .filter({ hasText: EDITOR })
  await expect(suspendedTarget).toContainText('Suspended')
  await expect
    .poll(async () => {
      const res = await request.get(
        `${API}/api/v1/companies/${companyId}/members?status=suspended`,
        { headers: { cookie: owner.cookie } }
      )
      const members = (await res.json()).data as Array<{ userId: string; status: string }>
      return members.find((member) => member.userId === editor.userId)?.status
    })
    .toBe('suspended')
  // Suspension signs the member out of every session, so the old cookie is no longer signed in.
  const suspendedRead = await request.get(
    `${API}/api/v1/companies/${encodeURIComponent(companyId)}/planning`,
    {
      headers: { cookie: editor.cookie },
    }
  )
  expect(suspendedRead.status()).toBe(401)
  await suspendedTarget.getByTestId('member-menu').click()
  await expect(ownerPage.getByTestId('member-suspend')).toHaveCount(0)
  await ownerPage.getByTestId('member-restore').click()
  await ownerPage
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Restore membership' })
    .click()
  await expect(activeTarget).toBeVisible()
  await expect(activeTarget).not.toContainText('Suspended')
  await expect(ownerPage.getByRole('tab', { name: 'Suspended', exact: true })).toHaveCount(0)
  // Restoring does not bring sessions back; the member signs in again.
  const restoredEditor = { ...editor, cookie: await signInUser(request, EDITOR) }
  await signEditorOutEverywhere(ownerPage, request, restoredEditor)

  // Lose only the reply. The member directory has no session state to verify.
  const newSession = await signInUser(request, EDITOR)
  await ownerPage.route('**/members/*/sessions', async (route) => {
    const response = await route.fetch()
    expect(response.status()).toBe(200)
    await route.abort()
  })
  await signEditorOutEverywhere(
    ownerPage,
    request,
    { cookie: newSession },
    'We could not confirm whether the member was signed out. Signing them out again will also end any new sessions.'
  )
  await assertOwnershipIsNotAMemberRowAction(
    ownerContext,
    ownerPage,
    request,
    owner,
    editor,
    companyId
  )
}

test('admin manages members but not owner-only ops; ownership changes only by transfer; no cross-company leak', async ({
  page,
  request,
  newObservedContext,
}) => {
  const { owner, admin, editor, companyId } = await setupMembersApi(request)

  await manageAdminMembers(page, request, { owner, admin, editor, companyId })

  await manageOwnerMembers(newObservedContext, request, { owner, admin, editor, companyId })
})
