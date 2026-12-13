import { test, expect } from './dbFixtures'
import type { Locator, Page } from './dbFixtures'
import { waitForAppLanding, selectShadOption } from './browserTestKit'
import { openFirstCompanySetup, finishFirstCompanySetup } from './firstCompanyTestKit'
import { TOUR_ANCHORS } from '../apps/frontend/src/lib/tourAnchors'
import { resetServer } from './serverTestState'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function finishTour(popover: Locator, stopCount: number, finalTitle: string): Promise<void> {
  for (let stop = 1; stop < stopCount; stop += 1)
    await popover.getByRole('button', { name: 'Next' }).click()
  await expect(popover.getByText(`${stopCount} of ${stopCount}`)).toBeVisible()
  await expect(popover.getByText(finalTitle)).toBeVisible()
  await popover.getByRole('button', { name: 'Done' }).click()
  await expect(popover).toHaveCount(0)
}

async function finishOptionalClientWork(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Add a client', exact: true }).click()
  await page.getByRole('button', { name: 'Add client', exact: true }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Kord Industries')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('client-row').filter({ hasText: 'Kord Industries' })).toBeVisible()
  await page.getByRole('link', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'Add project', exact: true }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Blue Beetle launch')
  await selectShadOption(page.getByRole('combobox', { name: 'Client', exact: true }), {
    label: 'Kord Industries',
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByTestId('project-row').filter({ hasText: 'Blue Beetle launch' })
  ).toBeVisible()
}

test.describe('getting started', () => {
  test('lets an eligible admin explore after warning that example records are editable', async ({
    page,
    dbServer,
  }) => {
    resetServer({ withSeed: false, target: dbServer.target })
    await page.goto('/')
    await expect(page.getByTestId('company-setup')).toBeVisible()
    await page.getByLabel('Company name').fill('Daily Planet')
    await page.getByRole('button', { name: 'Create company', exact: true }).click()
    await waitForAppLanding(page, page.locator('#main'))
    await page
      .getByTestId('getting-started')
      .getByRole('button', { name: 'Explore with example data' })
      .click()
    const warning = page.getByRole('alertdialog', { name: 'Add example data?' })
    await expect(warning).toContainText('ordinary editable company records')
    await warning.getByRole('button', { name: 'No' }).click()
    await expect(warning).toHaveCount(0)
    await page
      .getByTestId('getting-started')
      .getByRole('button', { name: 'Explore with example data' })
      .click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Add example data' }).click()
    await expect(page.getByTestId('scheduler-grid')).toBeVisible()
    await expect(
      page.getByTestId('scheduler-row').filter({ hasText: 'Barbara Gordon' })
    ).toBeVisible()
    await expect(page.getByTestId('allocation-bar').first()).toBeVisible()
    await expect(page.getByText('Example data added.', { exact: true })).toBeVisible()
    await expect(
      page.getByText('Your first booking is on the Schedule.', { exact: true })
    ).toHaveCount(0)
  })

  test('tracks the first booking while client work remains optional', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openFirstCompanySetup(page)
    await page.getByLabel('Company name').fill('Queen Consolidated')
    await page.getByRole('button', { name: 'Create company', exact: true }).click()
    await expect(page.getByTestId('product-orientation')).toBeVisible()
    await expect(page.getByTestId('getting-started')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Go to Resources' })).toBeInViewport({ ratio: 1 })
    await waitForAppLanding(page, page.locator('#main'))
    const card = page.getByTestId('getting-started')
    await expect(card).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Getting started' })).toHaveAttribute(
      'aria-valuenow',
      '0'
    )
    await expect(card.getByRole('listitem')).toHaveCount(5)
    await card.getByRole('link', { name: 'Add someone to the schedule' }).click()
    await expect(page.getByTestId('getting-started-progress')).toBeVisible()
    await expect(card).toHaveCount(0)
    await page.getByRole('button', { name: 'Add resource' }).click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Bruce Wayne')
    await page.getByLabel('Job title').fill('Designer')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('progressbar', { name: 'Getting started' })).toHaveAttribute(
      'aria-valuenow',
      '1'
    )

    await page.getByRole('link', { name: 'Activities' }).click()
    await page.getByRole('button', { name: 'Add activity' }).click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Wayne planning')
    await page.getByRole('radio', { name: 'Internal' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('progressbar', { name: 'Getting started' })).toHaveAttribute(
      'aria-valuenow',
      '2'
    )

    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(page.getByTestId('getting-started-progress')).toBeVisible()
    await expect(card).toHaveCount(0)
    await page.getByRole('button', { name: 'Show checklist' }).click()
    await expect(card.getByRole('heading', { name: 'Optional client work' })).toBeVisible()
    await finishOptionalClientWork(page)

    await page.getByRole('link', { name: 'Schedule' }).click()
    await page.getByRole('button', { name: 'Add allocation for Bruce Wayne' }).click()
    const dialog = page.getByRole('dialog', { name: 'New allocation' })
    await selectShadOption(dialog.getByRole('combobox', { name: 'Activity', exact: true }), {
      label: 'Wayne planning',
    })
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(
      page.getByText('Your first booking is on the Schedule.', { exact: true })
    ).toBeVisible()
    await expect(card).toHaveCount(0)
    await expect(page.getByTestId('getting-started-progress')).toHaveCount(0)
  })

  test('No keeps guidance and Yes dismisses it', { tag: '@engine' }, async ({ page }) => {
    await openFirstCompanySetup(page)
    await finishFirstCompanySetup(page, 'Queen Consolidated')
    await page.getByTestId('getting-started-dismiss').click()
    await expect(page.getByText('Hide this checklist for everyone?')).toBeVisible()
    await page.getByRole('button', { name: 'No' }).click()
    await expect(page.getByTestId('getting-started-progress')).toBeVisible()
    await page.getByTestId('getting-started-dismiss').click()
    await page.getByRole('button', { name: 'Yes' }).click()
    await expect(page.getByTestId('getting-started-progress')).toHaveCount(0)
    await page.getByRole('link', { name: 'Help', exact: true }).click()
    await page.getByTestId('show-tour').click()
    await expect(page.locator('.driver-popover')).toContainText('1 of 8')
    await finishTour(page.locator('.driver-popover'), 8, 'Viewer: Search, filters and weeks')
  })

  test(
    '"Show me around" runs the authenticated Owner tour',
    { tag: '@engine' },
    async ({ page }) => {
      await openFirstCompanySetup(page)
      await finishFirstCompanySetup(page, 'Queen Consolidated')
      await page.getByRole('link', { name: 'Settings', exact: true }).click()
      await page.getByRole('button', { name: 'Show checklist' }).click()
      await page.getByTestId('getting-started-tour').click()
      const popover = page.locator('.driver-popover')
      await expect(popover).toBeVisible()
      await expect(page).toHaveURL(/\/$/)
      await expect(popover.getByText('Owner: Import and export schedules')).toBeVisible()
      await expect(popover.getByText('1 of 8')).toBeVisible()
      for (const selector of TOUR_ANCHORS) await expect(page.locator(selector)).toBeVisible()
      await finishTour(popover, 8, 'Viewer: Search, filters and weeks')
    }
  )
})

test.describe('server-backed role tour', { tag: '@engine' }, () => {
  test('returns from Help to Schedule and shows all eight Owner stops', async ({ page }) => {
    await page.goto('/settings')
    await waitForAppLanding(page, page.locator('#main'))
    await expect(page.getByRole('heading', { name: 'Choose a company' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Switch company/i })).toHaveCount(0)
    // The example company has finished all five steps, so the strip is gone and the tour starts
    // from Help.
    await expect(page.getByTestId('getting-started')).toHaveCount(0)
    await page.getByRole('link', { name: 'Help', exact: true }).click()
    await expect(page).toHaveURL(/\/help$/)
    await page.getByTestId('show-tour').click()

    const popover = page.locator('.driver-popover')
    await expect(popover).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
    await expect(popover.getByText('Owner: Import and export schedules')).toBeVisible()
    await expect(popover.getByText('1 of 8')).toBeVisible()
    await expect(page.locator('[data-nav="/team"]')).toBeVisible()

    for (let stop = 1; stop < 8; stop += 1)
      await popover.getByRole('button', { name: 'Next' }).click()
    await expect(popover.getByText('8 of 8')).toBeVisible()
    await expect(popover.getByText('Viewer: Search, filters and weeks')).toBeVisible()
    await expect(page.getByTestId('scheduler-grid')).toBeVisible()
    await expect(page.getByTestId('scheduler-toolbar')).toBeVisible()
    await popover.getByRole('button', { name: 'Done' }).click()
    await expect(popover).toHaveCount(0)
  })
})
