import { test, expect } from './dbFixtures'
import type { APIRequestContext } from './dbFixtures'
import {
  AUTH_API as API,
  AUTH_PASSWORD as PASSWORD,
  bootstrapOrg,
  createTestPerson,
  sendPlanningIntent,
  masqueradeTokenHeaders,
  createTestMember,
  signUpUser as signUp,
} from './authTestKit'
import { waitForAppLanding } from './browserTestKit'

// Mocked HTTPS avatar URLs need bypassCSP against the worker server's `img-src 'self' data:` header.
test.use({ authenticated: false, bypassCSP: true, contextOptions: { reducedMotion: 'reduce' } })

// The password server on this run’s auth API lane must enforce the same viewer restrictions as the UI.

// Shared auth setup comes from authTestKit.
const STAMP = Date.now()
const OWNER = `v-owner-${STAMP}@capacitylens.dev`
const VIEWER = `v-viewer-${STAMP}@capacitylens.dev`
const EDITOR = `v-editor-${STAMP}@capacitylens.dev`
const VIEWER_AVATAR_URL = 'https://images.example/viewer-person.png'

async function signInAndOpen(page: import('@playwright/test').Page, email: string) {
  await page.goto('/')
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a company' })).toHaveCount(0)
  // The intro is once-per-device; on the second sign-in it won't reappear. Wait for either the intro
  // or the app (Schedule heading) to settle the race, then dismiss the intro if present.
  await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
  await expect(page.getByRole('heading', { name: 'Schedule' })).toBeVisible()
}

async function assertViewerWriteRejected(
  request: APIRequestContext,
  companyId: string,
  cookie: string
) {
  const newClientId = crypto.randomUUID()
  const directWrite = await request.post(
    `${API}/api/v1/companies/${companyId}/planning/mutations`,
    {
      headers: await masqueradeTokenHeaders(request, cookie),
      data: {
        mutationId: crypto.randomUUID(),
        intent: {
          operation: 'catalogue.create',
          entity: {
            entity: 'clients',
            id: newClientId,
            fields: { name: 'Should be rejected', color: '#76a5e7' },
          },
        },
      },
    }
  )
  expect(directWrite.status()).toBe(403)
}

async function createViewerScenario(request: APIRequestContext) {
  const owner = await signUp(OWNER)
  const viewer = await signUp(VIEWER)
  const editor = await signUp(EDITOR)
  const companyId = await bootstrapOrg(request, owner.cookie, `Viewer Studio ${STAMP}`)
  const clientId = crypto.randomUUID()
  await sendPlanningIntent(request, owner.cookie, companyId, {
    operation: 'catalogue.create',
    entity: {
      entity: 'clients',
      id: clientId,
      fields: { name: 'Viewer-visible client', color: '#76a5e7' },
    },
  })
  const resourceId = crypto.randomUUID()
  await createTestPerson(request, owner.cookie, companyId, {
    id: resourceId,
    name: 'Viewer-visible person',
    jobTitle: 'Designer',
    avatarUrl: VIEWER_AVATAR_URL,
  })
  for (const [who, role] of [
    [viewer, 'viewer'],
    [editor, 'editor'],
  ] as const) {
    createTestMember(companyId, who.email, role)
  }
  await assertViewerWriteRejected(request, companyId, viewer.cookie)
  return { resourceId }
}

// This end-to-end permission contrast intentionally keeps both roles in one session.

test('a viewer sees no edit affordances; an editor does; a direct viewer write is 403', async ({
  page,
  request,
  context,
}) => {
  const { resourceId } = await createViewerScenario(request)
  await page.route(VIEWER_AVATAR_URL, (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      ),
    })
  )

  await signInAndOpen(page, VIEWER)

  // Team & access remains available so a Viewer can understand the role without being shown the
  // company context, directory or management controls.
  await expect(page.getByTestId('getting-started')).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
  const companyDetails = page
    .getByRole('heading', { name: 'Company details', exact: true })
    .locator('xpath=ancestor::*[@data-slot="settings-row"]')
  await expect(companyDetails.getByRole('textbox', { name: 'Company name' })).toHaveCount(0)
  await expect(companyDetails.getByRole('cell', { name: 'Viewer Studio ' + STAMP })).toBeVisible()
  await expect(companyDetails.getByRole('combobox', { name: 'Language' })).toHaveCount(0)
  await expect(companyDetails.getByRole('cell', { name: 'English' })).toBeVisible()

  await page.getByRole('link', { name: 'Account', exact: true }).click()
  const currentAccess = page.getByTestId('current-access')
  await expect(currentAccess).toContainText('Viewer')
  await expect(currentAccess.getByText('View the schedule')).toHaveCount(0)
  await currentAccess.getByTestId('permissions-toggle').click()
  await expect(currentAccess.getByText('View the schedule')).toBeVisible()
  await expect(currentAccess.getByText('Edit scheduling data')).toHaveClass(/text-muted/)
  await page.getByRole('link', { name: 'Team & access' }).click()
  await expect(page.getByText(/An Owner or Admin manages invitations/)).toBeVisible()
  await expect(page.getByTestId('members-section')).toHaveCount(0)

  await page.getByRole('link', { name: 'Clients' }).click()
  await expect(page.getByRole('heading', { name: 'Clients' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add client' })).toHaveCount(0)
  const viewerClientRow = page
    .getByTestId('client-row')
    .filter({ hasText: 'Viewer-visible client' })
  await expect(viewerClientRow).toBeVisible()
  await expect(viewerClientRow.getByRole('button')).toHaveCount(1)
  await expect(
    viewerClientRow.getByRole('button', { name: 'View Viewer-visible client in the schedule' })
  ).toBeVisible()

  await page.getByRole('link', { name: 'Resources' }).click()
  const viewerResourceRow = page
    .getByTestId('resource-row')
    .filter({ hasText: 'Viewer-visible person' })
  await expect(viewerResourceRow).toBeVisible()
  await expect(
    viewerResourceRow.getByRole('button', { name: 'Edit Viewer-visible person' })
  ).toHaveCount(0)

  await page.getByRole('link', { name: 'Schedule' }).click()
  const viewerScheduleTrigger = page.getByRole('button', {
    name: "View Viewer-visible person's schedule VP",
  })
  await expect(viewerScheduleTrigger.locator('img')).toHaveAttribute('src', VIEWER_AVATAR_URL)
  await expect(viewerScheduleTrigger.locator('img')).toHaveAttribute(
    'referrerpolicy',
    'no-referrer'
  )
  await expect(page.getByTestId('scheduler-grid')).toBeVisible()
  await page.getByRole('button', { name: 'Show filters' }).click()
  await expect(page.getByRole('radiogroup', { name: 'Draw mode' })).toHaveCount(0)
  await expect(page.getByTestId('undo-button')).toHaveCount(0)
  await expect(page.getByTestId('redo-button')).toHaveCount(0)

  await expect(page.getByTestId('allocation-bar')).toHaveCount(0)
  const lane = page.locator(`[data-testid="resource-lane"][data-resource-id="${resourceId}"]`)
  await expect(lane).toBeVisible()
  const box = await lane.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    await page.mouse.move(box.x + 30, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 150, box.y + box.height / 2)
    await page.mouse.up()
  }
  await expect(page.getByRole('dialog', { name: 'Add allocation' })).toHaveCount(0)
  await expect(page.getByTestId('allocation-bar')).toHaveCount(0)

  await context.clearCookies()
  await signInAndOpen(page, EDITOR)

  await expect(page.getByTestId('getting-started')).toBeVisible()
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
  const editorCompanyDetails = page
    .getByRole('heading', { name: 'Company details', exact: true })
    .locator('xpath=ancestor::*[@data-slot="settings-row"]')
  await expect(editorCompanyDetails.getByRole('combobox', { name: 'Language' })).toHaveCount(0)
  await expect(editorCompanyDetails.getByRole('cell', { name: 'English' })).toBeVisible()
  const editorCompanyName = page.getByRole('textbox', { name: 'Company name' })
  await expect(editorCompanyName).toBeEnabled()
  await editorCompanyName.fill(`Viewer Studio ${STAMP} Editors`)
  await page.getByRole('button', { name: 'Save name' }).click()
  await expect(page.getByRole('button', { name: 'Save name' })).toHaveCount(0)
  await page.reload()
  const reloadedCompanyName = page.getByRole('textbox', { name: 'Company name' })
  await expect(reloadedCompanyName).toHaveValue(`Viewer Studio ${STAMP} Editors`)
  await reloadedCompanyName.fill(`Viewer Studio ${STAMP} Revised`)
  await page.getByRole('button', { name: 'Save name' }).click()
  await expect(page.getByRole('button', { name: 'Save name' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Company name' })).toHaveValue(
    `Viewer Studio ${STAMP} Revised`
  )
  await page.getByRole('link', { name: 'Schedule' }).click()

  await expect(page.getByRole('link', { name: 'Invite your team' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await expect(page.getByTestId('current-access')).toContainText('Editor')
  await page.getByRole('link', { name: 'Team & access' }).click()
  await expect(page.getByText(/An Owner or Admin manages invitations/)).toBeVisible()
  await expect(page.getByTestId('members-section')).toHaveCount(0)

  await page.getByRole('link', { name: 'Clients' }).click()
  await expect(page.getByRole('heading', { name: 'Clients' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add client' })).toBeVisible()
  const editorClientRow = page
    .getByTestId('client-row')
    .filter({ hasText: 'Viewer-visible client' })
  await expect(editorClientRow.getByRole('button', { name: /^Edit / })).toBeVisible()
  await expect(
    editorClientRow.getByRole('button', { name: 'Archive Viewer-visible client' })
  ).toBeVisible()

  await page.getByRole('link', { name: 'Schedule' }).click()
  await page.getByRole('button', { name: 'Show filters' }).click()
  await expect(page.getByRole('radiogroup', { name: 'Draw mode' })).toBeVisible()
  await expect(page.getByTestId('undo-button')).toBeVisible()
})
