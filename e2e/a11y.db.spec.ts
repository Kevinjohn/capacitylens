import { test, expect } from './dbFixtures'
import type { Page } from './dbFixtures'
import AxeBuilder from '@axe-core/playwright'
import {
  computedStyles,
  disableCssMotion,
  expectEditableBar,
  openApp,
  resetSchedulerScroll,
  setTheme,
  setZoom,
  showScheduleFilters,
} from './browserTestKit'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

// Keep every axe scan on the same serious/critical filter and diagnostics so severity handling cannot drift.
async function settledAxe(page: Page): Promise<void> {
  await disableCssMotion(page)
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze()
  const blocking = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  )
  expect(
    blocking,
    JSON.stringify(
      blocking.map((v) => ({ id: v.id, nodes: v.nodes.length })),
      null,
      2
    )
  ).toEqual([])
}

// Disable entrance animations so axe samples settled colours (mid-fade reads as
// false low-contrast). The app honours prefers-reduced-motion.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

// Chromium-only accessibility and keyboard coverage (no @engine tag so axe does not run 3x).
test.describe('Accessibility and keyboard navigation', () => {
  test('scheduler has no serious or critical accessibility violations', async ({ page }) => {
    await openApp(page)
    await expect(page.getByTestId('scheduler-grid')).toBeVisible()
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    const scheduleTrigger = page
      .getByTestId('scheduler-row')
      .filter({ hasText: 'Bruce Wayne' })
      .getByTestId('person-schedule-trigger')
    await expect(scheduleTrigger).toHaveAttribute('aria-label', /BW$/)
    const wireframesLane = page
      .getByTestId('resource-lane')
      .filter({ has: page.getByText('Wireframes') })
    await expect(wireframesLane).toHaveAccessibleName(/Wireframes/)
    await settledAxe(page)
  })

  test('scheduler in dark mode has no serious or critical violations', async ({ page }) => {
    await setTheme(page, 'dark')
    await openApp(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByTestId('scheduler-grid')).toBeVisible()
    await settledAxe(page)
  })

  async function openDrawMode(page: Page): Promise<void> {
    await openApp(page)
    await showScheduleFilters(page)
    await expect(page.getByTestId('scheduler-grid')).toBeVisible()
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    await page.getByRole('radio', { name: 'Time off', exact: true }).click()
    await expect(page.getByTestId('scheduler-grid')).toHaveAttribute('data-draw-mode', 'timeOff')
    await disableCssMotion(page)
    await expect(page.getByTestId('allocation-bar').first()).toBeVisible()
    const timeOffBlock = page.locator('[data-resource-id="r-tyler"]').getByTestId('timeoff-block')
    await expect(timeOffBlock).toBeVisible()
    const treatment = await computedStyles(timeOffBlock, [
      'background-color',
      'background-image',
      'box-shadow',
      'color',
    ])
    expect(treatment['background-color']).toBe('rgb(250, 204, 21)')
    expect(treatment['background-image']).toContain('repeating-linear-gradient')
    expect(treatment['box-shadow']).toContain('6px 1px')
    expect(treatment.color).toBe('rgb(28, 34, 48)')
  }

  test('scheduler in time-off draw mode has no serious or critical violations', async ({
    page,
  }) => {
    await openDrawMode(page)
    await settledAxe(page)
  })

  test('scheduler in time-off draw mode (dark) has no serious or critical violations', async ({
    page,
  }) => {
    await setTheme(page, 'dark')
    await openDrawMode(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await settledAxe(page)
  })

  async function openAllocationEditor(page: Page): Promise<void> {
    await openApp(page)
    await disableCssMotion(page)
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    const bar = page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' }).first()
    await expect(bar).toBeVisible()
    await expectEditableBar(bar)
    await bar.scrollIntoViewIfNeeded()
    await bar.click()
    await expect(page.getByRole('dialog', { name: 'Edit allocation' })).toBeVisible()
  }

  test('the allocation editor dialog has no serious or critical violations', async ({ page }) => {
    await openAllocationEditor(page)
    await settledAxe(page)
  })

  test('the allocation editor dialog (dark) has no serious or critical violations', async ({
    page,
  }) => {
    await setTheme(page, 'dark')
    await openAllocationEditor(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await settledAxe(page)
  })

  test('a resource form dialog has no serious or critical violations', async ({ page }) => {
    await openApp(page, '/resources')
    await page.getByRole('button', { name: 'Add resource' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await settledAxe(page)
  })

  test('a confirm dialog (dark) danger button has no serious or critical violations', async ({
    page,
  }) => {
    await setTheme(page, 'dark')
    await openApp(page, '/clients')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page
      .getByTestId('client-row')
      .filter({ hasText: 'Queen Consolidated' })
      .getByRole('button', { name: 'Archive Queen Consolidated' })
      .click()
    const dialog = page.getByRole('alertdialog', { name: 'Archive client?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Archive', exact: true })).toBeVisible()
    await settledAxe(page)
  })

  test('the empty schedule has no serious or critical violations', async ({ page }) => {
    await openApp(page)
    await showScheduleFilters(page)
    await page.getByLabel('Search people').fill('zzznobody')
    await expect(page.getByTestId('scheduler-empty')).toBeVisible()
    await settledAxe(page)
  })

  test('the empty schedule (dark) has no serious or critical violations', async ({ page }) => {
    await setTheme(page, 'dark')
    await openApp(page)
    await showScheduleFilters(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.getByLabel('Search people').fill('zzznobody')
    await expect(page.getByTestId('scheduler-empty')).toBeVisible()
    await settledAxe(page)
  })

  test('the diagnostics page has no serious or critical violations', async ({ page }) => {
    await openApp(page, '/diagnostics')
    await expect(page.getByTestId('diagnostics-report-text')).toContainText('Observed at:')
    await settledAxe(page)
  })

  test('the scheduler toolbar reflows without horizontal scroll at 320px', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
    await page.setViewportSize({ width: 320, height: 480 })
    await openApp(page)
    await showScheduleFilters(page)
    const toolbar = page.getByTestId('scheduler-toolbar')
    await expect(toolbar).toBeVisible()
    const overflow = await toolbar.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }))
    expect(
      overflow.scrollWidth,
      `toolbar overflows by ${overflow.scrollWidth - overflow.clientWidth}px at 320 CSS px`
    ).toBeLessThanOrEqual(overflow.clientWidth + 1)
  })

  test('a focused allocation bar is not obscured by the sticky header or left column', async ({
    page,
  }) => {
    await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
    await page.setViewportSize({ width: 1000, height: 420 })
    await openApp(page)
    await setZoom(page, 4)
    const grid = page.getByTestId('scheduler-grid')
    await expect(grid).toBeVisible()

    const bar = grid.locator('[data-alloc-id="a-tyler-1"]')
    await expect(bar).toBeVisible()

    const before = await grid.evaluate((el) => {
      const g = el as HTMLElement
      g.scrollTop = g.scrollHeight
      g.scrollLeft = g.scrollWidth
      return { scrollTop: g.scrollTop, scrollLeft: g.scrollLeft }
    })
    await page.waitForTimeout(150)
    expect(before.scrollTop).toBeGreaterThan(0)
    expect(before.scrollLeft).toBeGreaterThan(0)

    await bar.focus()
    await expect(bar).toBeFocused()
    await page.waitForTimeout(250)

    const after = await grid.evaluate((el) => ({
      scrollTop: (el as HTMLElement).scrollTop,
      scrollLeft: (el as HTMLElement).scrollLeft,
    }))
    expect(after.scrollTop !== before.scrollTop || after.scrollLeft !== before.scrollLeft).toBe(
      true
    )

    const headerBox = (await grid.locator('[role="row"]').first().boundingBox())!
    const headerBottom = headerBox.y + headerBox.height
    const leftColBox = (await grid.locator('[role="columnheader"]').first().boundingBox())!
    const leftColRight = leftColBox.x + leftColBox.width
    const barBox = (await bar.boundingBox())!

    expect(barBox.y).toBeGreaterThanOrEqual(headerBottom - 1)
    expect(barBox.x).toBeGreaterThanOrEqual(leftColRight - 1)
  })

  // Keyboard navigation & ARIA contracts (US-KBD-01..03, 05)
  test('an allocation bar is focusable and Enter opens the editor', async ({ page }) => {
    await openApp(page)
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    const bar = page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' })
    await expectEditableBar(bar)
    await bar.focus()
    await expect(bar).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Edit allocation' })).toBeVisible()
  })

  test('arrow keys move a focused bar by a day', async ({ page }) => {
    await openApp(page)
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    const bar = page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' })
    await expect(bar).toHaveAccessibleName(/1 Jun to 4 Jun/)
    await expectEditableBar(bar)
    await bar.focus()
    await expect(bar).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(bar).toHaveAccessibleName(/2 Jun to 5 Jun/)
    await expect(bar).toBeFocused()
  })

  test('a dialog traps focus, closes on Escape, and restores its trigger', async ({ page }) => {
    await openApp(page, '/resources')
    const trigger = page.getByRole('button', { name: 'Add resource' })
    await trigger.focus()
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog', { name: 'Add resource' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')

    const name = page.getByRole('textbox', { name: 'Name', exact: true })
    const save = page.getByRole('button', { name: 'Save', exact: true })
    await expect(name).toBeFocused()

    await save.focus()
    await page.keyboard.press('Tab')
    await expect(name).toBeFocused()

    await page.keyboard.press('Shift+Tab')
    await expect(save).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('the scheduler exposes grid roles and an sr-only per-row capacity summary', async ({
    page,
  }) => {
    await openApp(page)
    const grid = page.getByRole('grid', { name: 'Resource schedule' })
    await expect(grid).toBeVisible()
    await expect(grid).toHaveAttribute('aria-colcount', '2')
    const bruceHeader = page.getByRole('rowheader', { name: /Bruce Wayne/ })
    await expect(bruceHeader).toBeVisible()
    const bruceRow = page
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: /Bruce Wayne/ }) })
    const lane = bruceRow.getByRole('gridcell')
    await expect(lane).toBeVisible()
    await expect(lane).toHaveAccessibleName(/./)
    await expect(lane).toHaveAttribute('aria-colindex', '2')
    await expect(bruceHeader.getByText(/\d+ allocations?\./)).toBeAttached()
  })

  test('an invalid field is marked aria-invalid and described by the error', async ({ page }) => {
    await openApp(page, '/resources')
    await page.getByRole('button', { name: 'Add resource' }).click()
    await page.getByRole('button', { name: 'Save' }).click()

    const name = page.getByRole('textbox', { name: 'Name', exact: true })
    await expect(name).toHaveAttribute('aria-invalid', 'true')
    const describedBy = await name.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    await expect(page.getByRole('alert')).toHaveAttribute('id', describedBy!)

    await name.fill('Accessible resource')
    const workingDays = page.getByRole('group', { name: 'Working days' })
    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
      await page.getByRole('radio', { name: `${day} Not working` }).click()
    }
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(name).not.toHaveAttribute('aria-invalid', 'true')
    await expect(name).not.toHaveAttribute('aria-describedby')
    await expect(workingDays).toHaveAttribute('aria-invalid', 'true')
    const workingDaysDescribedBy = await workingDays.getAttribute('aria-describedby')
    expect(workingDaysDescribedBy).toBeTruthy()
    await expect(page.getByRole('alert')).toHaveAttribute('id', workingDaysDescribedBy!)

    await page.getByRole('radio', { name: 'Monday Full day' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(
      page.getByTestId('resource-row').filter({ hasText: 'Accessible resource' })
    ).toBeVisible()
  })
})
