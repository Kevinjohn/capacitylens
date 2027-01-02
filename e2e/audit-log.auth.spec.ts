import { test, expect } from './dbFixtures'
import type { APIRequestContext, Page } from './dbFixtures'
import {
  AUTH_API as API,
  AUTH_PASSWORD as PASSWORD,
  bootstrapOrg,
  signUpUserWithId,
  createTestMember,
  masqueradeTokenHeaders,
} from './authTestKit'
import { waitForAppLanding, selectShadOption } from './browserTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

const STAMP = Date.now()
const OWNER = `audit-owner-${STAMP}@capacitylens.dev`
const MEMBER = `audit-member-${STAMP}@capacitylens.dev`
const SEEDED_MEMBER = `audit-seed-${STAMP}@capacitylens.dev`

async function signInAndOpenTeam(page: Page, email: string) {
  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await waitForAppLanding(page, page.locator('#main'))
  await page.getByRole('link', { name: 'Team & access' }).click()
  await expect(page.getByRole('tab', { name: 'Members', exact: true })).toBeVisible()
}

async function seedOlderRoleChanges(
  request: APIRequestContext,
  ownerCookie: string,
  companyId: string,
  memberId: string
) {
  for (let index = 0; index < 26; index += 1) {
    const response = await request.patch(
      `${API}/api/v1/companies/${companyId}/members/${memberId}`,
      {
        headers: await masqueradeTokenHeaders(request, ownerCookie),
        data: { role: index % 2 === 0 ? 'viewer' : 'editor' },
      }
    )
    expect(response.status(), `seed role change ${index + 1}`).toBe(200)
  }
}

test('Owner sees a real role change and can load older company activity', async ({
  page,
  request,
}) => {
  const owner = await signUpUserWithId(OWNER, 'Sam Patel')
  await signUpUserWithId(MEMBER, 'Alex Kim')
  const seededMember = await signUpUserWithId(SEEDED_MEMBER, 'Morgan Lee')
  const companyId = await bootstrapOrg(request, owner.cookie, `Audit Studio ${STAMP}`)
  createTestMember(companyId, MEMBER, 'editor')
  createTestMember(companyId, SEEDED_MEMBER, 'editor')
  await seedOlderRoleChanges(request, owner.cookie, companyId, seededMember.userId)

  await signInAndOpenTeam(page, OWNER)
  const memberRow = page
    .getByTestId('members-table')
    .getByTestId('member-row')
    .filter({ hasText: 'Alex Kim' })
  await memberRow.getByTestId('member-edit').click()
  const dialog = page.getByRole('dialog')
  await selectShadOption(dialog.getByTestId('member-role-select').getByRole('combobox'), 'viewer')
  await dialog.getByTestId('member-role-save').click()
  await expect(memberRow.getByTestId('member-role')).toContainText('Viewer')

  const auditTab = page.getByRole('tab', { name: 'Audit log' })
  await auditTab.click()
  await expect(auditTab).toHaveAttribute('aria-selected', 'true')
  const log = page.getByTestId('company-audit-log')
  const changedRow = log
    .getByRole('row')
    .filter({ hasText: 'Sam Patel' })
    .filter({ hasText: 'Changed Alex Kim’s role' })
  await expect(changedRow).toBeVisible()
  await expect(log.getByRole('row')).toHaveCount(26)
  await log.getByRole('button', { name: 'Load older activity' }).click()
  await expect(log.getByRole('row')).toHaveCount(28)
  await expect(log.getByRole('row').nth(26)).toBeFocused()
  await expect(log.getByRole('button', { name: 'Load older activity' })).toHaveCount(0)
  await expect(log.getByText('Changed Alex Kim’s role')).toHaveCount(1)
  await expect(log.getByText('Changed Morgan Lee’s role')).toHaveCount(26)
})

test('an Admin can manage members without receiving the Audit log tab', async ({
  page,
  request,
}) => {
  const owner = await signUpUserWithId(`audit-admin-owner-${STAMP}@capacitylens.dev`)
  const adminEmail = `audit-admin-${STAMP}@capacitylens.dev`
  await signUpUserWithId(adminEmail)
  const companyId = await bootstrapOrg(request, owner.cookie, `Audit Admin Studio ${STAMP}`)
  createTestMember(companyId, adminEmail, 'admin')
  await signInAndOpenTeam(page, adminEmail)
  await expect(page.getByRole('tab', { name: 'Audit log' })).toHaveCount(0)
})
