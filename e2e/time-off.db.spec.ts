import { test, expect } from './dbFixtures'
import {
  AUTH_API,
  AUTH_PASSWORD,
  bootstrapOrg,
  createTestMember,
  createTestPerson,
  sendPlanningIntent,
  signUpUser,
} from './authTestKit'
import {
  freezeBrowserDate,
  goToSeedWeek,
  isPlanningMutation,
  openApp,
  resetSchedulerScroll,
  selectShadOption,
  setZoom,
  waitForAppLanding,
} from './browserTestKit'

test.describe('Time off', { tag: '@engine' }, () => {
  // Covers US-TOF-01..05.
  test('books time off and shows it as a labelled block on the schedule', async ({ page }) => {
    await openApp(page, '/timeoff')
    await page.getByRole('button', { name: 'Add time off' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add time off' })
    await selectShadOption(dialog.getByLabel('Resource'), { label: 'Clark Kent' })
    const start = dialog.getByLabel('Start')
    const end = dialog.getByLabel('End')
    await start.fill('2026-06-16')
    await expect(end).toHaveValue('2026-06-16')
    await end.fill('2026-06-19')
    await start.fill('2026-06-17')
    await expect(end).toHaveValue('2026-06-19')
    const note = dialog.getByRole('textbox', { name: 'Note' })
    await expect(note).toHaveJSProperty('tagName', 'INPUT')
    await note.fill('Conference')
    await page.getByRole('button', { name: 'Save' }).click()

    const clarkGroup = page
      .getByTestId('timeoff-group')
      .filter({ has: page.getByRole('heading', { name: 'Clark Kent', exact: true }) })
    await expect(clarkGroup.getByTestId('timeoff-row')).toBeVisible()

    await clarkGroup.getByRole('button', { name: /^Edit / }).click()
    const editor = page.getByRole('dialog', { name: 'Edit time off' })
    await expect(editor.getByRole('textbox', { name: 'Note' })).toHaveValue('Conference')
    await editor.getByRole('button', { name: 'Cancel' }).click()

    await page.getByRole('link', { name: 'Schedule' }).click()
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    await expect(
      page.locator('[data-resource-id="r-nike"]').getByTestId('timeoff-block')
    ).toBeVisible()
  })
  test('groups current and future entries by resource and orders groups and dates', async ({
    page,
  }) => {
    await openApp(page, '/timeoff')

    await page.getByRole('button', { name: 'Add time off' }).click()
    let dialog = page.getByRole('dialog', { name: 'Add time off' })
    await selectShadOption(dialog.getByLabel('Resource'), { label: 'Clark Kent' })
    await dialog.getByLabel('Start').fill('2026-06-17')
    await dialog.getByLabel('End').fill('2026-06-19')
    await dialog.getByRole('button', { name: 'Save' }).click()

    await page.getByRole('button', { name: 'Add time off' }).click()
    dialog = page.getByRole('dialog', { name: 'Add time off' })
    await selectShadOption(dialog.getByLabel('Resource'), { label: 'Bruce Wayne' })
    await dialog.getByLabel('Start').fill('2026-06-08')
    await dialog.getByLabel('End').fill('2026-06-09')
    await dialog.getByRole('button', { name: 'Save' }).click()

    const groups = page.getByTestId('timeoff-group')
    await expect(groups).toHaveCount(2)
    // Per-resource groups sit one level below the page's "Company closures" / "Personal time off"
    // section headings, so a group's own name is an h3.
    await expect(groups.locator('h3')).toHaveText(['Bruce Wayne', 'Clark Kent'])

    const bruceRows = groups.nth(0).getByTestId('timeoff-row')
    await expect(bruceRows).toHaveCount(2)
    await expect(bruceRows.nth(0)).toContainText('Mon 8th Jun')
    await expect(bruceRows.nth(1)).toContainText('Wed 10th Jun')

    await bruceRows
      .nth(0)
      .getByRole('button', { name: /^Edit / })
      .click()
    await expect(
      page.getByRole('dialog', { name: 'Edit time off' }).getByLabel('Start')
    ).toHaveValue('2026-06-08')
  })
  test('keeps the list row terse (start date + day count); the type label stays on the timeline', async ({
    page,
  }) => {
    await openApp(page, '/timeoff')
    const row = page
      .getByTestId('timeoff-group')
      .filter({ has: page.getByRole('heading', { name: 'Bruce Wayne', exact: true }) })
      .getByTestId('timeoff-row')
    // The list row omits the end date and type, so the count is its only duration summary.
    // (Seed: Bruce off 10–12 June, starting a Wednesday, three inclusive days.)
    await expect(row).toContainText('Wed 10th Jun')
    await expect(row).toContainText('3 days')
    await expect(row).not.toContainText('Holiday')

    // The readable type label still lives on the timeline block (zoom 1w so the label renders).
    await page.getByRole('link', { name: 'Schedule' }).click()
    await setZoom(page, 1)
    await goToSeedWeek(page)
    const block = page.locator('[data-resource-id="r-tyler"]').getByTestId('timeoff-block')
    await expect(block).toContainText('Holiday')
    await expect(block).not.toContainText('holiday')
  })
  test('edits a time-off entry and the list reflects the change', async ({ page }) => {
    await openApp(page, '/timeoff')
    const row = page
      .getByTestId('timeoff-group')
      .filter({ has: page.getByRole('heading', { name: 'Bruce Wayne', exact: true }) })
      .getByTestId('timeoff-row')
    await row.getByRole('button', { name: /^Edit / }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit time off' })
    await selectShadOption(dialog.getByLabel('Type'), { label: 'Sick' })
    // exact: the seed entry's Note ("Long weekend") otherwise substring-matches "End".
    await dialog.getByLabel(/^End/).fill('2026-06-11')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(row).toContainText('Wed 10th Jun')
    await expect(row).toContainText('2 days')
    await expect(row).not.toContainText('3 days')

    // Reopen the editor to confirm the selected type persisted; the list does not show it.
    await row.getByRole('button', { name: /^Edit / }).click()
    await expect(page.getByRole('dialog', { name: 'Edit time off' }).getByLabel('Type')).toHaveText(
      'Sick'
    )
  })
  test('supports editing time off at desktop and phone widths', async ({ page }) => {
    await openApp(page, '/timeoff')
    const row = page
      .getByTestId('timeoff-group')
      .filter({ has: page.getByRole('heading', { name: 'Bruce Wayne', exact: true }) })
      .getByTestId('timeoff-row')

    await row.getByRole('button', { name: /^Edit / }).click()
    let dialog = page.getByRole('dialog', { name: 'Edit time off' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel(/^End/).fill('2026-06-11')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(row).toContainText('2 days')

    await page.setViewportSize({ width: 360, height: 740 })
    await page
      .getByRole('dialog', { name: 'Best in landscape' })
      .getByRole('button', { name: 'Got it' })
      .click()
    await row.getByRole('button', { name: /^Edit / }).click()
    dialog = page.getByRole('dialog', { name: 'Edit time off' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Start')).toHaveValue('2026-06-10')
    await expect(dialog.getByLabel(/^End/)).toHaveValue('2026-06-11')
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeInViewport()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport()
    await expect(dialog.getByRole('textbox', { name: 'Note' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    await selectShadOption(dialog.getByLabel('Type'), { label: 'Sick' })
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toHaveCount(0)

    await row.getByRole('button', { name: /^Edit / }).click()
    await expect(page.getByRole('dialog', { name: 'Edit time off' }).getByLabel('Type')).toHaveText(
      'Sick'
    )
  })
  test('deletes a time-off entry after confirmation, and Undo restores it', async ({ page }) => {
    await openApp(page, '/timeoff')
    const bruceGroup = page
      .getByTestId('timeoff-group')
      .filter({ has: page.getByRole('heading', { name: 'Bruce Wayne', exact: true }) })
    const row = bruceGroup.getByTestId('timeoff-row')

    await page.getByRole('link', { name: 'Schedule' }).click()
    await setZoom(page, 1)
    await goToSeedWeek(page)
    const block = page.locator('[data-resource-id="r-tyler"]').getByTestId('timeoff-block')
    await expect(block).toContainText('Holiday')
    await page.getByRole('link', { name: 'Time off' }).click()

    await row.getByRole('button', { name: 'Delete' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Delete time off?' })
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(row).toBeVisible()

    await row.getByRole('button', { name: 'Delete' }).click()
    await dialog.getByRole('button', { name: 'Delete' }).click()
    await expect(row).toHaveCount(0)
    await page.getByRole('link', { name: 'Schedule' }).click()
    await expect(block).toHaveCount(0)

    await page.keyboard.press('Meta+z')
    await expect(block).toContainText('Holiday')
    await page.getByRole('link', { name: 'Time off' }).click()
    await expect(bruceGroup.getByTestId('timeoff-row')).toBeVisible()
  })
  test('creates repeated time off as independent entries', async ({ page }) => {
    await openApp(page, '/timeoff')
    await page.getByRole('button', { name: 'Add time off' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add time off' })
    await selectShadOption(dialog.getByLabel('Resource'), { label: 'Bruce Wayne' })
    await dialog.getByLabel('Start').fill('2026-06-26')
    await dialog.getByLabel('End').fill('2026-06-27')
    await selectShadOption(dialog.getByTestId('timeoff-repeat'), {
      label: 'Monthly on the last Friday',
    })
    await dialog.getByTestId('timeoff-repeat-until').fill('2027-05-31')

    const preview = dialog.getByTestId('timeoff-repeat-preview')
    await expect(preview).toContainText('Creates 12 entries')
    await expect(preview).toContainText('Final entry: 28 – 29 May 2027')
    await dialog.getByText('Show all dates').click()
    await expect(dialog.getByTestId('timeoff-repeat-ranges').getByRole('listitem')).toHaveCount(12)
    await dialog.getByRole('button', { name: 'Save' }).click()

    const bruceRows = page
      .getByTestId('timeoff-group')
      .filter({ has: page.getByRole('heading', { name: 'Bruce Wayne', exact: true }) })
      .getByTestId('timeoff-row')
    await expect(bruceRows).toHaveCount(13)

    await bruceRows
      .nth(1)
      .getByRole('button', { name: /^Edit / })
      .click()
    const editor = page.getByRole('dialog', { name: 'Edit time off' })
    await expect(editor.getByLabel('Repeat')).toHaveCount(0)
    await editor.getByRole('button', { name: 'Cancel' }).click()

    await page.getByRole('link', { name: 'Schedule' }).click()
    const bruceLane = page.locator('[data-resource-id="r-tyler"]')
    await expect.poll(() => bruceLane.getByTestId('timeoff-block').count()).toBeGreaterThan(1)
    const undo = page.getByTestId('undo-button')
    await expect(undo).toBeEnabled()
    await undo.click()
    await expect(bruceLane.getByTestId('timeoff-block')).toHaveCount(1)
    await page.getByRole('link', { name: 'Time off' }).click()
    await expect(bruceRows).toHaveCount(1)
    await page.getByRole('link', { name: 'Schedule' }).click()
    await page.getByTestId('redo-button').click()
    await expect.poll(() => bruceLane.getByTestId('timeoff-block').count()).toBeGreaterThan(1)
    await page.getByRole('link', { name: 'Time off' }).click()
    await expect(bruceRows).toHaveCount(13)
  })
})

test.describe('Time off role permissions', () => {
  test.use({ authenticated: false, contextOptions: { reducedMotion: 'reduce' } })

  for (const repeat of [false, true]) {
    test(`an Editor creates ${repeat ? 'repeated' : 'single'} time off without a restricted note`, async ({
      page,
      request,
    }) => {
      const suffix = `${Date.now()}-${repeat ? 'repeat' : 'single'}`
      const owner = await signUpUser(`time-off-owner-${suffix}@capacitylens.dev`)
      const editor = await signUpUser(`time-off-editor-${suffix}@capacitylens.dev`)
      const companyId = await bootstrapOrg(request, owner.cookie, `Wayne Time Off ${suffix}`)
      const resourceId = crypto.randomUUID()
      await createTestPerson(request, owner.cookie, companyId, {
        id: resourceId,
        name: 'Barbara Gordon',
        jobTitle: 'Designer',
      })
      createTestMember(companyId, editor.email, 'editor')

      await freezeBrowserDate(page)
      await page.goto('/')
      await page.getByRole('heading', { name: 'Sign in' }).waitFor()
      await page.getByLabel('Email').fill(editor.email)
      await page.getByLabel('Password').fill(AUTH_PASSWORD)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))

      await page.getByRole('link', { name: 'Time off' }).click()
      await page.getByRole('button', { name: 'Add time off' }).click()
      const dialog = page.getByRole('dialog', { name: 'Add time off' })
      await expect(dialog.getByLabel('Note')).toHaveCount(0)
      await selectShadOption(dialog.getByLabel('Resource'), { label: 'Barbara Gordon' })
      await dialog.getByLabel('Start').fill('2026-11-02')
      await dialog.getByLabel('End').fill('2026-11-03')
      if (repeat) {
        await selectShadOption(dialog.getByTestId('timeoff-repeat'), { label: 'Weekly' })
        await dialog.getByTestId('timeoff-repeat-until').fill('2026-11-09')
        await expect(dialog.getByTestId('timeoff-repeat-preview')).toContainText(
          'Creates 2 entries'
        )
      }
      const responsePromise = page.waitForResponse((response) =>
        isPlanningMutation(response.request(), repeat ? 'timeOff.repeat' : 'timeOff.create')
      )
      await dialog.getByRole('button', { name: 'Save' }).click()
      expect((await responsePromise).status()).toBe(200)
      const row = page
        .getByTestId('timeoff-group')
        .filter({ hasText: 'Barbara Gordon' })
        .getByTestId('timeoff-row')
      await expect(row).toHaveCount(repeat ? 2 : 1)
      const stored = await request.get(
        `${AUTH_API}/api/v1/companies/${encodeURIComponent(companyId)}/planning`,
        { headers: { cookie: owner.cookie } }
      )
      expect(stored.status()).toBe(200)
      const state = (
        (await stored.json()) as {
          data: { data: { timeOff: Array<{ resourceId: string; note: string | null }> } }
        }
      ).data.data
      expect(state.timeOff.filter((entry) => entry.resourceId === resourceId)).toHaveLength(
        repeat ? 2 : 1
      )
      expect(
        state.timeOff
          .filter((entry) => entry.resourceId === resourceId)
          .every((entry) => entry.note === null)
      ).toBe(true)
    })
  }

  test("an Editor is told before a delete that Undo cannot bring back a note they can't see", async ({
    page,
    request,
  }) => {
    const suffix = `${Date.now()}-delete`
    const owner = await signUpUser(`time-off-owner-${suffix}@capacitylens.dev`)
    const editor = await signUpUser(`time-off-editor-${suffix}@capacitylens.dev`)
    const companyId = await bootstrapOrg(request, owner.cookie, `Wayne Time Off ${suffix}`)
    const resourceId = crypto.randomUUID()
    await createTestPerson(request, owner.cookie, companyId, {
      id: resourceId,
      name: 'Barbara Gordon',
      jobTitle: 'Designer',
    })
    await sendPlanningIntent(request, owner.cookie, companyId, {
      operation: 'timeOff.create',
      timeOff: {
        id: crypto.randomUUID(),
        resourceId,
        startDate: '2026-11-02',
        endDate: '2026-11-03',
        type: 'holiday',
        note: 'Surgery',
      },
    })
    createTestMember(companyId, editor.email, 'editor')

    await freezeBrowserDate(page)
    await page.goto('/')
    await page.getByRole('heading', { name: 'Sign in' }).waitFor()
    await page.getByLabel('Email').fill(editor.email)
    await page.getByLabel('Password').fill(AUTH_PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await waitForAppLanding(page, page.getByRole('heading', { name: 'Schedule' }))
    await page.getByRole('link', { name: 'Time off' }).click()
    const row = page
      .getByTestId('timeoff-group')
      .filter({ hasText: 'Barbara Gordon' })
      .getByTestId('timeoff-row')
    await row.getByRole('button', { name: 'Delete' }).click()

    const dialog = page.getByRole('alertdialog', { name: 'Delete time off?' })
    await expect(dialog).toContainText(
      "If it has a note you can't see, Undo won't bring that note back."
    )
    await expect(page.getByText('Surgery')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Delete' }).click()
    await expect(row).toHaveCount(0)

    // The entry itself comes back.
    await page.keyboard.press('Meta+z')
    await expect(row).toBeVisible()
  })
})
