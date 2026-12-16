import { expect, test } from './dbFixtures'
import {
  AUTH_PASSWORD,
  bootstrapOrg,
  createTestMember,
  createTestPerson,
  sendPlanningIntent,
  signUpUser,
} from './authTestKit'
import {
  boundingBoxOrThrow,
  disableWeekSnap,
  dismissLandscapeHint,
  focusByKeyboard,
  freezeBrowserDate,
  goToSeedWeek,
  nudgeScheduler,
  openApp,
  probeSchedulerGeometry,
  resetSchedulerScroll,
  setTheme,
  setZoom,
  showScheduleFilters,
  waitForAppLanding,
} from './browserTestKit'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function assertReadOnlySchedule(page: import('@playwright/test').Page) {
  const sheet = page.getByRole('dialog', { name: "Bruce Wayne's schedule" })
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('aria-modal', 'true')
  await expect(page.getByTestId('person-schedule-sheet')).toHaveCount(1)
  await expect(page.getByTestId('person-schedule-entry')).toHaveCount(3)
  // Visual Design is tentative and hidden in the grid, but the personal view ignores that filter.
  await expect(sheet).toContainText('Visual Design')
  await expect(sheet).toContainText('Long weekend')
  await expect(sheet.getByTestId('person-schedule-header')).toContainText(
    // A same-month range collapses the repeated month: "1 – 28 Jun" as well as "28 Jun – 4 Jul".
    /\d{1,2}( [A-Z][a-z]{2})? – \d{1,2} [A-Z][a-z]{2}/
  )
  await expect(sheet.getByTestId('person-schedule-header')).not.toContainText(/Four weeks:|2026/)
  await expect(sheet).not.toContainText(/Confirmed|Tentative|Completed|Series through/)
  await expect(
    sheet.getByRole('button', { name: /Edit|Delete|Save|Duplicate|Reassign/ })
  ).toHaveCount(0)
  return sheet
}

async function assertGridPreserved(
  page: import('@playwright/test').Page,
  grid: import('@playwright/test').Locator,
  before: { scrollLeft: number; scrollTop: number; leftDate: string },
  gridElement: Awaited<ReturnType<import('@playwright/test').Locator['elementHandle']>>
) {
  expect(
    await page
      .getByTestId('scheduler-grid')
      .evaluate((node, original) => node.isSameNode(original), gridElement)
  ).toBe(true)
  expect(await grid.evaluate((node) => (node as HTMLElement).scrollLeft)).toBe(before.scrollLeft)
  expect(await grid.evaluate((node) => (node as HTMLElement).scrollTop)).toBe(before.scrollTop)
  expect((await probeSchedulerGeometry(page)).leftDate).toBe(before.leftDate)
  await expect(page.getByLabel('Search people')).toHaveValue('Bruce')
  await expect(page.getByLabel('Filter by project')).toHaveText('All projects')
  await expect(
    page
      .getByTestId('scheduler-filter-controls')
      .getByRole('button', { name: 'Tentative', exact: true, includeHidden: true })
  ).toHaveAttribute('aria-pressed', 'false')
}

async function prepareFilteredGrid(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await disableWeekSnap(page)
  await openApp(page)
  await setZoom(page, 4)
  await goToSeedWeek(page)
  await showScheduleFilters(page)
  await page
    .getByTestId('scheduler-filter-controls')
    .getByRole('button', { name: 'Tentative', exact: true })
    .click()
  await page.getByLabel('Search people').fill('Bruce')
  await resetSchedulerScroll(page)
  await nudgeScheduler(page, 5)

  const grid = page.getByTestId('scheduler-grid')
  const gridElement = await grid.elementHandle()
  const before = {
    scrollLeft: await grid.evaluate((node) => (node as HTMLElement).scrollLeft),
    scrollTop: await grid.evaluate((node) => (node as HTMLElement).scrollTop),
    leftDate: (await probeSchedulerGeometry(page)).leftDate,
  }
  return { grid, gridElement, before }
}

test(
  'opens from the trigger with both keyboard activation keys',
  { tag: '@engine' },
  async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openApp(page)
    const trigger = page.getByRole('button', { name: "View Bruce Wayne's schedule BW" })

    await focusByKeyboard(page, trigger)
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: "Bruce Wayne's schedule" })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()

    await page.keyboard.press('Space')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
)

test(
  'uses the avatar as the sole trigger with resting, hover, and focus cues',
  { tag: '@engine' },
  async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openApp(page)
    const trigger = page.getByRole('button', { name: "View Bruce Wayne's schedule BW" })
    const triggerBox = await boundingBoxOrThrow(trigger)
    expect(triggerBox.width).toBe(28)
    expect(triggerBox.height).toBe(28)

    const avatar = trigger.getByTestId('person-schedule-avatar')
    const eye = trigger.getByTestId('person-schedule-eye')
    await expect(avatar).toHaveCSS('opacity', '1')
    await expect(eye).toHaveCSS('opacity', '0')
    await focusByKeyboard(page, trigger)
    await expect(trigger).toBeFocused()
    await expect(avatar).toHaveCSS('opacity', '0')
    await expect(eye).toHaveCSS('opacity', '1')
    await trigger.hover()
    await expect(avatar).toHaveCSS('opacity', '0')
    await expect(eye).toHaveCSS('opacity', '1')
    await page.mouse.move(900, 700)
    await expect(trigger).toBeFocused()
    await expect(avatar).toHaveCSS('opacity', '0')
    await expect(eye).toHaveCSS('opacity', '1')
    await page.keyboard.press('Tab')
    await expect(trigger).not.toBeFocused()
    await expect(avatar).toHaveCSS('opacity', '1')
    await expect(eye).toHaveCSS('opacity', '0')

    await trigger.hover()
    await expect(avatar).toHaveCSS('opacity', '0')
    await expect(eye).toHaveCSS('opacity', '1')
    await page.mouse.move(900, 700)
    await expect(avatar).toHaveCSS('opacity', '1')
    await expect(eye).toHaveCSS('opacity', '0')
    await expect(trigger).toHaveCSS('cursor', 'pointer')

    const identityColumn = page
      .getByTestId('scheduler-row')
      .filter({ hasText: 'Bruce Wayne' })
      .locator('[role="rowheader"]')
    const identityBox = await boundingBoxOrThrow(identityColumn)
    expect(identityBox.width).toBe(256)
  }
)

test(
  'renders three drawer entries with dark-theme colors',
  { tag: '@engine' },
  async ({ page }) => {
    await setTheme(page, 'dark')
    await page.setViewportSize({ width: 1440, height: 900 })
    await openApp(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    const trigger = page.getByRole('button', { name: "View Bruce Wayne's schedule BW" })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: "Bruce Wayne's schedule" })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByTestId('person-schedule-entry')).toHaveCount(3)
    const colours = await dialog.evaluate((element) => {
      const styles = getComputedStyle(element)
      return { background: styles.backgroundColor, foreground: styles.color }
    })
    expect(colours.background).not.toBe('rgba(0, 0, 0, 0)')
    expect(colours.foreground).not.toBe('')
  }
)

test.describe('Individual schedule drawer', { tag: '@engine' }, () => {
  test('opens as one read-only dialog and preserves the grid state', async ({ page }) => {
    const { grid, gridElement, before } = await prepareFilteredGrid(page)
    const trigger = page.getByRole('button', { name: "View Bruce Wayne's schedule BW" })
    await expect(trigger).toHaveAttribute('title', "View Bruce Wayne's schedule")
    await trigger.click()
    const sheet = await assertReadOnlySchedule(page)
    const sheetBox = await sheet.boundingBox()
    expect(sheetBox).not.toBeNull()
    expect(sheetBox!.width).toBe(400)
    expect(sheetBox!.x + sheetBox!.width).toBeCloseTo(1440, 0)
    await assertGridPreserved(page, grid, before, gridElement)
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(trigger).toBeFocused()
    expect(await grid.evaluate((node) => (node as HTMLElement).scrollLeft)).toBe(before.scrollLeft)
  })
  test('traps focus, closes with Escape, and fits a narrow layout', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openApp(page)
    const normalTrigger = page.getByRole('button', { name: "View Bruce Wayne's schedule BW" })
    const normalRow = page.getByTestId('scheduler-row').filter({ hasText: 'Bruce Wayne' })
    const normalRowBox = await normalRow.boundingBox()
    expect(normalRowBox).not.toBeNull()
    expect(normalRowBox!.height).toBeGreaterThanOrEqual(60)
    await normalTrigger.click()

    const dialog = page.getByRole('dialog', { name: "Bruce Wayne's schedule" })
    const close = dialog.getByRole('button', { name: 'Close' })
    await expect(close).toBeFocused()
    for (const key of ['Tab', 'Shift+Tab', 'Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      await expect(close).toBeFocused()
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(normalTrigger).toBeFocused()

    await page.setViewportSize({ width: 520, height: 800 })
    await dismissLandscapeHint(page)
    await page.setViewportSize({ width: 520, height: 800 })
    expect(page.viewportSize()).toEqual({ width: 520, height: 800 })
    const narrowTrigger = page.getByRole('button', { name: "View Bruce Wayne's schedule BW" })
    await expect(narrowTrigger).toBeVisible()
    await narrowTrigger.click()
    const narrowSheet = page.getByRole('dialog', { name: "Bruce Wayne's schedule" })
    await expect(narrowSheet).toBeVisible()
    const narrowBox = await narrowSheet.boundingBox()
    expect(narrowBox).not.toBeNull()
    expect(narrowBox!.width).toBeLessThanOrEqual(520)
    expect(narrowBox!.x).toBeGreaterThanOrEqual(0)
    expect(narrowBox!.x + narrowBox!.width).toBeLessThanOrEqual(520)
    await page.keyboard.press('Escape')
    await expect(narrowSheet).toHaveCount(0)
  })
})

test.describe('Individual schedule drawer privacy', () => {
  test.use({ authenticated: false })

  test('viewer cannot read personal time-off notes or private names, while the owner can', async ({
    page,
    request,
    context,
  }) => {
    const stamp = Date.now()
    const resourceId = crypto.randomUUID()
    const clientId = crypto.randomUUID()
    const projectId = crypto.randomUUID()
    const activityId = crypto.randomUUID()
    const privateNote = 'Owner-only medical appointment'
    const realClient = 'Kane Industries Acquisition'
    const realProject = 'Gotham Renewal'

    const owner = await signUpUser(`clark-kent-${stamp}@capacitylens.dev`)
    const viewer = await signUpUser(`kara-zor-el-${stamp}@capacitylens.dev`)
    const companyId = await bootstrapOrg(request, owner.cookie, `Wayne Privacy Studio ${stamp}`)
    await createTestPerson(request, owner.cookie, companyId, {
      id: resourceId,
      name: 'Victor Stone',
      jobTitle: 'Developer',
    })
    await sendPlanningIntent(request, owner.cookie, companyId, {
      operation: 'timeOff.create',
      timeOff: {
        id: crypto.randomUUID(),
        resourceId,
        startDate: '2026-06-10',
        endDate: '2026-06-11',
        type: 'sick',
        note: privateNote,
      },
    })
    await sendPlanningIntent(request, owner.cookie, companyId, {
      operation: 'catalogue.create',
      entity: {
        entity: 'clients',
        id: clientId,
        fields: { name: realClient, color: '#76a5e7', isPrivate: true, codeName: 'Nightwing' },
      },
    })
    await sendPlanningIntent(request, owner.cookie, companyId, {
      operation: 'catalogue.create',
      entity: {
        entity: 'projects',
        id: projectId,
        fields: {
          clientId,
          name: realProject,
          color: '#e776b8',
          isPrivate: true,
          codeName: 'Aurora',
        },
      },
    })
    await sendPlanningIntent(request, owner.cookie, companyId, {
      operation: 'catalogue.create',
      entity: {
        entity: 'activities',
        id: activityId,
        fields: { name: 'Private project delivery', kind: 'project', projectId, phaseId: null },
      },
    })
    await sendPlanningIntent(request, owner.cookie, companyId, {
      operation: 'allocation.create',
      allocation: {
        id: crypto.randomUUID(),
        resourceId,
        activityId,
        projectId: null,
        startDate: '2026-06-01',
        endDate: '2026-06-05',
        hoursPerDay: 8,
        status: 'confirmed',
      },
    })
    createTestMember(companyId, viewer.email, 'viewer')

    const signInAndOpenDrawer = async (email: string) => {
      await freezeBrowserDate(page)
      await page.goto('/')
      await page.getByRole('heading', { name: 'Sign in' }).waitFor()
      await page.getByLabel('Email').fill(email)
      await page.getByLabel('Password').fill(AUTH_PASSWORD)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('heading', { name: 'Choose a company' })).toHaveCount(0)
      await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
      await setZoom(page, 1)
      await goToSeedWeek(page)
      const row = page.getByTestId('scheduler-row').filter({ hasText: 'Victor Stone' })
      await expect(row).toBeVisible()
      await row.getByRole('button', { name: "View Victor Stone's schedule VS" }).click()
      return page.getByRole('dialog', { name: "Victor Stone's schedule" })
    }

    const viewerSheet = await signInAndOpenDrawer(viewer.email)
    await expect(viewerSheet).toBeVisible()
    await expect(viewerSheet).toContainText('Sick')
    await expect(viewerSheet).toContainText('10 – 11 Jun')
    await expect(viewerSheet).not.toContainText('2026')
    await expect(viewerSheet).not.toContainText(privateNote)
    await expect(page.locator(`[title*="${privateNote}"]`)).toHaveCount(0)
    await expect(viewerSheet).not.toContainText(realClient)
    await expect(viewerSheet).not.toContainText(realProject)
    await expect(viewerSheet).toContainText('"Nightwing"')
    await expect(viewerSheet).toContainText('"Aurora"')
    await expect(
      page.locator(
        `[aria-label*="${realClient}"], [title*="${realClient}"], [aria-label*="${realProject}"], [title*="${realProject}"]`
      )
    ).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(viewerSheet).toHaveCount(0)

    await context.clearCookies()
    const ownerSheet = await signInAndOpenDrawer(owner.email)
    await expect(ownerSheet).toBeVisible()
    await expect(ownerSheet).toContainText(privateNote)
    await expect(ownerSheet).toContainText(realClient)
    await expect(ownerSheet).toContainText(realProject)
  })
})
