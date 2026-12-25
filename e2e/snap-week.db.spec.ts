import { test, expect } from './dbFixtures'
import { openFirstCompanySetup, finishFirstCompanySetup } from './firstCompanyTestKit'
import {
  disableWeekSnap,
  nudgeScheduler as nudge,
  openApp,
  probeSchedulerGeometry as probe,
  selectShadOption,
  settledSchedulerLeftDate as settledLeftDate,
  setZoom,
  waitForWeekSnap,
} from './browserTestKit'

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 800 } })

// Idle week snapping floors free scroll to the account’s week start. Navigation snapping is covered separately.
test.describe('Week snap', { tag: '@engine' }, () => {
  test('keeps the visible week when the timeline switches to week columns and back', async ({
    page,
  }) => {
    await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
    await openApp(page)
    await setZoom(page, 2)
    await page.getByRole('button', { name: 'Today', exact: true }).click()
    const before = await settledLeftDate(page)
    expect(before).not.toBe('')
    await page.setViewportSize({ width: 360, height: 780 })
    await expect(page.getByTestId('scheduler-day-tier')).toHaveCount(0)
    const currentWeek = page.locator('[data-week-start="2026-06-01"]')
    await expect(currentWeek).toBeInViewport()
    const labelEdge = await page
      .getByTestId('scheduler-resource-header')
      .evaluate((e) => e.getBoundingClientRect().right)
    await expect
      .poll(() =>
        currentWeek
          .evaluate((e) => e.getBoundingClientRect().left)
          .then((x) => Math.abs(x - labelEdge))
      )
      .toBeLessThan(2)
    await page.setViewportSize({ width: 1440, height: 800 })
    await expect(page.getByTestId('scheduler-day-tier')).toBeVisible()
    expect(await settledLeftDate(page)).toBe(before)
  })

  test('a stray scroll nudge snaps back to the week start', async ({ page }) => {
    await openApp(page)
    await setZoom(page, 1)

    // Poll, not a single read: under parallel load (Firefox especially) the zoom-click scroll +
    // header layout can still be settling on the first probe, sampling a transient sub-pixel
    // boundary that reads as the adjacent weekend column. Polling retries until it settles on the
    // known-correct Monday; a genuinely drifted grid never settles and times out (not vacuous).
    await expect.poll(async () => (await probe(page)).leftWeekday).toBe('Mon')

    await nudge(page, 2.5)
    await waitForWeekSnap(page)

    await expect.poll(async () => (await probe(page)).leftWeekday).toBe('Mon')
  })

  test('the snap FLOORS to the current week (not NEAREST), even past the half-week', async ({
    page,
  }) => {
    await openApp(page)
    await setZoom(page, 1)

    const mondayDate = await settledLeftDate(page)
    expect(mondayDate).toMatch(/Mon$/)

    // A Friday nudge distinguishes floor-to-this-week from nearest-week snapping, which would choose next Monday.
    await nudge(page, 4.5)
    await waitForWeekSnap(page)

    await expect.poll(async () => settledLeftDate(page), { timeout: 15_000 }).toBe(mondayDate)
  })

  test('with a Sunday week-start, the free-scroll snap floors to Sunday (not a hardcoded Monday)', async ({
    page,
  }) => {
    // Set Sunday as the new company week start during creation, since this setting is fixed afterwards.
    // The free-scroll snap should return a midweek nudge to Sunday.
    await openFirstCompanySetup(page)
    await selectShadOption(page.getByRole('combobox', { name: 'Week starts on' }), '0')
    await finishFirstCompanySetup(page, 'Sunday Co')

    // Turn "Minimise weekends" off (device pref): with it on, a week-start Sunday is a (collapsed)
    // weekend labelled "S", indistinguishable from a Saturday, making the column-width probe
    // unreliable. Off → the Sunday reads a full "Sun" and every column is the same width.
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByRole('tab', { name: 'My display', exact: true }).click()
    await page.getByRole('switch', { name: 'Minimise weekends' }).click()

    await page.getByRole('link', { name: 'Schedule' }).click()
    await page.getByRole('button', { name: 'Hide checklist', expanded: true }).click()
    await setZoom(page, 1)

    await expect.poll(async () => (await probe(page)).leftWeekday).toBe('Sun')

    await nudge(page, 2.5)
    await waitForWeekSnap(page)
    // Poll the settle on the known-correct Sunday (parallel-load Firefox can still be settling on a
    // single read); a grid that floored to the wrong day never settles here, so it isn't vacuous.
    await expect.poll(async () => (await probe(page)).leftWeekday).toBe('Sun')
  })

  test('with the test override OFF, the nudge sticks (and so proves the nudge moves off Monday)', async ({
    page,
  }) => {
    await disableWeekSnap(page)
    await openApp(page)
    await setZoom(page, 1)
    // Poll the open-flush precondition until the zoom-click scroll settles on Monday (parallel-load
    // Firefox can still be settling on a single read).
    await expect.poll(async () => (await probe(page)).leftWeekday).toBe('Mon')

    // With snapping disabled, the same nudge should stay on a midweek day.
    // This confirms the nudge moved away from Monday before the enabled snap test runs.
    await nudge(page, 2.5)
    await waitForWeekSnap(page)

    // A single post-settle read, not expect.poll: poll on a `not.toBe` would short-circuit on the
    // first transient non-Monday frame before any (wrong) snap could fire, passing vacuously.
    expect((await probe(page)).leftWeekday).not.toBe('Mon')
  })
})
