import { test, expect } from './dbFixtures'
import type { Locator, Page } from './dbFixtures'
import {
  boundingBoxOrThrow as box,
  commitPlanningChange,
  expectEditableBar,
  goToSeedWeek,
  isPlanningMutation,
  openApp,
  setZoom,
  settledSchedulerLeftDate,
} from './browserTestKit'

interface Point {
  x: number
  y: number
}

// Clark holds one booking, CMS Review from Monday 1 to Friday 5 June, and is free the week after.
const getClarkLane = (page: Page): Locator => page.locator('[data-resource-id="r-nike"]')

const getClarkBar = (page: Page): Locator => getClarkLane(page).getByTestId('allocation-bar')

const getDrawPreview = (page: Page): Locator =>
  page.getByTestId('resource-lane').locator('.border-brand')

const getNewBookingDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'New allocation' })

function readDayColumn(page: Page, date: string): Promise<{ x: number; width: number }> {
  return box(page.getByTestId('scheduler-day-tier').locator(`[data-date="${date}"]`))
}

/** The middle of Clark's row on a date. His only booking sits there on 1 to 5 June. */
async function readClarkPoint(page: Page, date: string): Promise<Point> {
  const column = await readDayColumn(page, date)
  const lane = await box(getClarkLane(page))
  return { x: column.x + column.width / 2, y: lane.y + lane.height / 2 }
}

/** Presses on Clark's row and moves along it, leaving the button held. Starting on his booking
 * drags it; starting on a free day draws a new one. */
async function pressAndMove(page: Page, from: string, to: string): Promise<void> {
  const start = await readClarkPoint(page, from)
  const end = await readClarkPoint(page, to)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 8 })
}

async function expectClarkBarStartsOn(page: Page, date: string): Promise<void> {
  // A bar is inset from its first column by a few pixels, far less than a column.
  await expect
    .poll(async () => {
      const bar = await box(getClarkBar(page))
      return Math.abs(bar.x - (await readDayColumn(page, date)).x)
    })
    .toBeLessThanOrEqual(8)
}

async function expectNewClarkBooking(page: Page, start: string, end: string): Promise<void> {
  const dialog = getNewBookingDialog(page)
  await expect(dialog.getByRole('heading')).toContainText('Clark Kent')
  await expect(dialog.getByLabel('Start')).toHaveValue(start)
  await expect(dialog.getByLabel(/^End/)).toHaveValue(end)
}

/** Records every planning write the page sends, so a test can show that a gesture sent none. */
function recordPlanningWrites(page: Page): string[] {
  const writes: string[] = []
  page.on('request', (request) => {
    if (isPlanningMutation(request)) writes.push(request.url())
  })
  return writes
}

/** Shortens the window until the last rows no longer fit, so the schedule scrolls vertically. */
async function prepareVerticalScroll(page: Page): Promise<void> {
  const viewport = page.viewportSize()
  if (!viewport) throw new Error('The test needs a fixed viewport.')
  const grid = await box(page.getByTestId('scheduler-grid'))
  const lastLane = await box(page.getByTestId('resource-lane').last())
  const spareHeight = grid.y + grid.height - (lastLane.y + lastLane.height)
  await page.setViewportSize({
    width: viewport.width,
    height: Math.round(viewport.height - spareHeight - 100),
  })
  await expect
    .poll(() =>
      page.getByTestId('scheduler-grid').evaluate((node) => node.scrollHeight - node.clientHeight)
    )
    .toBeGreaterThanOrEqual(90)
  // A new scrollbar can refit the columns, and a refit ends a gesture that has already started.
  await settledSchedulerLeftDate(page)
}

async function expectScheduleScrollSettled(page: Page): Promise<void> {
  let last = Number.NaN
  await expect
    .poll(async () => {
      const current = await page.getByTestId('scheduler-grid').evaluate((node) => node.scrollTop)
      const settled = current > 0 && current === last
      last = current
      return settled
    })
    .toBe(true)
}

/** Turns the wheel over the schedule until Clark's row has clearly moved up. */
async function scrollScheduleDown(page: Page): Promise<void> {
  const before = await readClarkPoint(page, '2026-06-02')
  await expect
    .poll(async () => {
      // WebKit can scroll by less than one wheel event asks for while a button is held.
      await page.mouse.wheel(0, 60)
      return (await readClarkPoint(page, '2026-06-02')).y
    })
    .toBeLessThanOrEqual(before.y - 40)
  await expectScheduleScrollSettled(page)
}

test.beforeEach(async ({ page }) => {
  // Tall enough to show every row, and two weeks show both Clark's booking and his free week.
  await page.setViewportSize({ width: 1280, height: 900 })
  await openApp(page)
  await setZoom(page, 2)
  await goToSeedWeek(page)
  await expectEditableBar(getClarkBar(page))
})

test.describe('Schedule gestures with a mouse', { tag: '@engine' }, () => {
  test('Escape cancels a draw, and the next draw opens its form', async ({ page }) => {
    const writes = recordPlanningWrites(page)
    await pressAndMove(page, '2026-06-08', '2026-06-10')
    await expect(getDrawPreview(page)).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(getDrawPreview(page)).toHaveCount(0)
    await page.mouse.up()

    await pressAndMove(page, '2026-06-11', '2026-06-12')
    await page.mouse.up()
    await expectNewClarkBooking(page, '2026-06-11', '2026-06-12')
    await expect(getDrawPreview(page)).toHaveCount(0)
    expect(writes).toHaveLength(0)
  })

  test('Escape cancels a drag, and the next drag saves', async ({ page }) => {
    const writes = recordPlanningWrites(page)
    await pressAndMove(page, '2026-06-02', '2026-06-04')
    await expectClarkBarStartsOn(page, '2026-06-03')

    await page.keyboard.press('Escape')
    await expectClarkBarStartsOn(page, '2026-06-01')
    await page.mouse.up()

    await pressAndMove(page, '2026-06-02', '2026-06-03')
    await commitPlanningChange(page, 'allocation.update', () => page.mouse.up())
    await expectClarkBarStartsOn(page, '2026-06-02')
    expect(writes).toHaveLength(1)
  })

  test('scrolling with the wheel during a draw keeps its person and days', async ({ page }) => {
    await prepareVerticalScroll(page)
    await pressAndMove(page, '2026-06-08', '2026-06-10')
    await scrollScheduleDown(page)
    await expect(getDrawPreview(page)).toBeVisible()

    const end = await readClarkPoint(page, '2026-06-11')
    await page.mouse.move(end.x, end.y, { steps: 4 })
    await page.mouse.up()
    await expectNewClarkBooking(page, '2026-06-08', '2026-06-11')
  })

  test('scrolling with the wheel during a drag drops on the row under the pointer', async ({
    page,
  }) => {
    await prepareVerticalScroll(page)
    // Bruce's row is the first, so his booking is in view before the schedule scrolls.
    const wireframes = page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' })
    const bar = await box(wireframes)
    const { x } = await readClarkPoint(page, '2026-06-02')
    const y = bar.y + bar.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 10, { steps: 4 })
    await scrollScheduleDown(page)

    const target = await readClarkPoint(page, '2026-06-02')
    await page.mouse.move(target.x, target.y, { steps: 8 })
    await commitPlanningChange(page, 'allocation.reassign', () => page.mouse.up())
    await expect(getClarkBar(page)).toHaveCount(2)
    await expect(getClarkBar(page).filter({ hasText: 'Wireframes' })).toBeVisible()
  })

  test('releasing a draw outside the schedule opens the form for its days', async ({ page }) => {
    await pressAndMove(page, '2026-06-08', '2026-06-10')
    const { x } = await readClarkPoint(page, '2026-06-10')
    const grid = await box(page.getByTestId('scheduler-grid'))
    await page.mouse.move(x, grid.y - 10, { steps: 4 })
    await page.mouse.up()
    await expectNewClarkBooking(page, '2026-06-08', '2026-06-10')
    await expect(getDrawPreview(page)).toHaveCount(0)
  })

  test('releasing a drag outside the schedule moves the booking along its own row', async ({
    page,
  }) => {
    await pressAndMove(page, '2026-06-02', '2026-06-04')
    const { x } = await readClarkPoint(page, '2026-06-04')
    const grid = await box(page.getByTestId('scheduler-grid'))
    await page.mouse.move(x, grid.y - 10, { steps: 4 })
    await commitPlanningChange(page, 'allocation.update', () => page.mouse.up())
    await expectClarkBarStartsOn(page, '2026-06-03')
  })

  test('a click on an empty day starts a one-day booking', async ({ page }) => {
    const { x, y } = await readClarkPoint(page, '2026-06-09')
    await page.mouse.click(x, y)
    await expectNewClarkBooking(page, '2026-06-09', '2026-06-09')
  })

  test('a click on a booking opens it', async ({ page }) => {
    const writes = recordPlanningWrites(page)
    const { x, y } = await readClarkPoint(page, '2026-06-03')
    await page.mouse.click(x, y)
    await expect(page.getByRole('dialog', { name: 'Edit allocation' })).toBeVisible()
    expect(writes).toHaveLength(0)
  })
})

/** Drives one finger through the browser's own touch input, so the browser decides whether a slide
 * scrolls, as it does for a person. Playwright's touchscreen can only tap. */
async function createFinger(page: Page) {
  const client = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: Point[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  return {
    press: (point: Point) => send('touchStart', [point]),
    slide: async (from: Point, to: Point) => {
      const steps = 8
      for (let step = 1; step <= steps; step += 1) {
        await send('touchMove', [
          {
            x: from.x + ((to.x - from.x) * step) / steps,
            y: from.y + ((to.y - from.y) * step) / steps,
          },
        ])
      }
    },
    lift: () => send('touchEnd', []),
    cancel: () => send('touchCancel', []),
  }
}

// Only Chromium accepts driven touch slides, so these tests do not carry the engine tag.
test.describe('Schedule gestures by touch', () => {
  test.use({ hasTouch: true })

  test('a vertical swipe scrolls the schedule and creates or moves nothing', async ({ page }) => {
    const writes = recordPlanningWrites(page)
    await prepareVerticalScroll(page)
    const finger = await createFinger(page)
    const start = await readClarkPoint(page, '2026-06-09')
    await finger.press(start)
    await finger.slide(start, { x: start.x, y: start.y - 120 })
    await finger.lift()

    await expectScheduleScrollSettled(page)
    await expect(getDrawPreview(page)).toHaveCount(0)
    await expect(getNewBookingDialog(page)).toHaveCount(0)
    await expectClarkBarStartsOn(page, '2026-06-01')

    await page.getByTestId('scheduler-grid').evaluate((node) => {
      node.scrollTop = 0
    })
    const next = await readClarkPoint(page, '2026-06-10')
    await page.touchscreen.tap(next.x, next.y)
    await expectNewClarkBooking(page, '2026-06-10', '2026-06-10')
    expect(writes).toHaveLength(0)
  })

  test('a finger drags a booking to a later day', async ({ page }) => {
    const finger = await createFinger(page)
    const start = await readClarkPoint(page, '2026-06-02')
    await finger.press(start)
    await finger.slide(start, await readClarkPoint(page, '2026-06-04'))
    await commitPlanningChange(page, 'allocation.update', () => finger.lift())
    await expectClarkBarStartsOn(page, '2026-06-03')
  })

  test('a cancelled touch ends a draw, and the next tap starts a booking', async ({ page }) => {
    const writes = recordPlanningWrites(page)
    const finger = await createFinger(page)
    await finger.press(await readClarkPoint(page, '2026-06-09'))
    await expect(getDrawPreview(page)).toBeVisible()

    await finger.cancel()
    await expect(getDrawPreview(page)).toHaveCount(0)

    const next = await readClarkPoint(page, '2026-06-11')
    await page.touchscreen.tap(next.x, next.y)
    await expectNewClarkBooking(page, '2026-06-11', '2026-06-11')
    expect(writes).toHaveLength(0)
  })

  test('a cancelled touch ends a drag, and the next drag saves', async ({ page }) => {
    const writes = recordPlanningWrites(page)
    const finger = await createFinger(page)
    const start = await readClarkPoint(page, '2026-06-02')
    await finger.press(start)
    await finger.slide(start, await readClarkPoint(page, '2026-06-04'))
    await expectClarkBarStartsOn(page, '2026-06-03')

    await finger.cancel()
    await expectClarkBarStartsOn(page, '2026-06-01')

    await finger.press(start)
    await finger.slide(start, await readClarkPoint(page, '2026-06-03'))
    await commitPlanningChange(page, 'allocation.update', () => finger.lift())
    await expectClarkBarStartsOn(page, '2026-06-02')
    expect(writes).toHaveLength(1)
  })

  test('a finger touching the row during a mouse draw does not change it', async ({ page }) => {
    await pressAndMove(page, '2026-06-08', '2026-06-10')
    const touched = await readClarkPoint(page, '2026-06-12')
    await page.touchscreen.tap(touched.x, touched.y)
    await expect(getDrawPreview(page)).toBeVisible()

    const end = await readClarkPoint(page, '2026-06-09')
    await page.mouse.move(end.x, end.y, { steps: 4 })
    await page.mouse.up()
    await expectNewClarkBooking(page, '2026-06-08', '2026-06-09')
  })

  test('a finger touching the booking during a mouse drag does not change it', async ({ page }) => {
    const writes = recordPlanningWrites(page)
    await pressAndMove(page, '2026-06-02', '2026-06-04')
    await expectClarkBarStartsOn(page, '2026-06-03')
    const touched = await readClarkPoint(page, '2026-06-05')
    await page.touchscreen.tap(touched.x, touched.y)

    await commitPlanningChange(page, 'allocation.update', () => page.mouse.up())
    await expectClarkBarStartsOn(page, '2026-06-03')
    expect(writes).toHaveLength(1)
    // A followed tap would have opened the booking's own form.
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
