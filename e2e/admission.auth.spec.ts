import { test, expect } from './dbFixtures'
import {
  AUTH_PASSWORD as PASSWORD,
  bootstrapOrg,
  printTestInvitation,
  signUpUser,
} from './authTestKit'
import { waitForAppLanding } from './browserTestKit'

test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

const STAMP = Date.now()
const OWNER = `admission-owner-${STAMP}@capacitylens.dev`
const PERSON = `admission-person-${STAMP}@capacitylens.dev`
const JOIN_OWNER = `admission-join-owner-${STAMP}@capacitylens.dev`
const JOIN_PERSON = `admission-join-person-${STAMP}@capacitylens.dev`

// The operator command prints an acceptance link instead of emailing it. An operator
// invitation has no inviter whose approval acceptance could record (an Owner or Admin's emailed
// invitation does, and its invitee enters directly), so this person still requests admission. An
// Owner or Admin's approval grants the membership with the invited role, so either way the
// approved person enters the application on Check again.
test('an invited person accepts, waits for approval, and enters with the invited role', async ({
  page,
  newObservedContext,
  request,
}) => {
  test.setTimeout(60_000)
  const owner = await signUpUser(OWNER)
  const companyId = await bootstrapOrg(request, owner.cookie, `Admission Studio ${STAMP}`)

  await page.goto(printTestInvitation(PERSON, 'editor', companyId))
  await expect(page.getByTestId('invite-role')).toHaveText('Editor')
  await page.getByTestId('invite-name').fill('Barry Allen')
  await page.getByTestId('invite-password').fill(PASSWORD)
  await page.getByTestId('invite-submit').click()

  const admission = page.getByTestId('access-admission')
  await expect(admission).toBeVisible()
  await admission.getByTestId('access-request-admission').click()
  await expect(admission).toContainText('An Owner or Admin will approve your access')

  const ownerContext = await newObservedContext({ reducedMotion: 'reduce' })
  try {
    const ownerPage = await ownerContext.newPage()
    await ownerPage.goto('/')
    await ownerPage.getByLabel('Email').fill(OWNER)
    await ownerPage.getByLabel('Password').fill(PASSWORD)
    await ownerPage.getByRole('button', { name: 'Sign in' }).click()
    await waitForAppLanding(ownerPage, ownerPage.locator('#main'))
    await ownerPage.getByRole('link', { name: 'Team & access' }).click()
    await ownerPage.getByRole('tab', { name: 'Waiting for approval', exact: true }).click()
    const waiting = ownerPage.getByTestId('admission-request').filter({ hasText: PERSON })
    await expect(waiting).toContainText('Editor')
    await waiting.getByTestId('admission-approve').click()
    await expect(waiting).toHaveCount(0)
  } finally {
    await ownerContext.close()
  }

  await admission.getByRole('button', { name: 'Check again' }).click()
  await waitForAppLanding(page, page.locator('#main'))
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await expect(page.getByTestId('current-access')).toContainText('Editor')
})

test('a person with an operator invitation for no company is approved and enters with the invited role', async ({
  page,
  newObservedContext,
  request,
}) => {
  test.setTimeout(60_000)
  const owner = await signUpUser(JOIN_OWNER)
  await bootstrapOrg(request, owner.cookie, `Admission Join Studio ${STAMP}`)

  await page.goto(printTestInvitation(JOIN_PERSON, 'editor'))
  await expect(page.getByTestId('invite-role')).toHaveText('Editor')
  await page.getByTestId('invite-name').fill('Barry Allen')
  await page.getByTestId('invite-password').fill(PASSWORD)
  await page.getByTestId('invite-submit').click()

  const admission = page.getByTestId('access-admission')
  await expect(admission).toBeVisible()
  await admission.getByTestId('access-request-admission').click()
  await expect(admission).toContainText('An Owner or Admin will approve your access')

  const ownerContext = await newObservedContext({ reducedMotion: 'reduce' })
  try {
    const ownerPage = await ownerContext.newPage()
    await ownerPage.goto('/')
    await ownerPage.getByLabel('Email').fill(JOIN_OWNER)
    await ownerPage.getByLabel('Password').fill(PASSWORD)
    await ownerPage.getByRole('button', { name: 'Sign in' }).click()
    await waitForAppLanding(ownerPage, ownerPage.locator('#main'))
    await ownerPage.getByRole('link', { name: 'Team & access' }).click()
    await ownerPage.getByRole('tab', { name: 'Waiting for approval', exact: true }).click()
    const waiting = ownerPage.getByTestId('admission-request').filter({ hasText: JOIN_PERSON })
    await expect(waiting).toContainText('Editor')
    await waiting.getByTestId('admission-approve').click()
    await expect(waiting).toHaveCount(0)
  } finally {
    await ownerContext.close()
  }

  // The invitation names no company, but the approval grants the membership with the invited role.
  await admission.getByRole('button', { name: 'Check again' }).click()
  await waitForAppLanding(page, page.locator('#main'))
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await expect(page.getByTestId('current-access')).toContainText('Editor')
})
