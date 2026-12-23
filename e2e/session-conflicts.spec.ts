import { expect, test } from './dbFixtures'
import type { APIRequestContext, Locator, Page } from './dbFixtures'
import type { Request } from '@playwright/test'
import { BOOTSTRAP_ADMIN, masqueradeTokenHeaders, revokeTestSessions } from './authTestKit'
import {
  boundingBoxOrThrow,
  expectEditableBar,
  goToSeedWeek,
  openApp,
  resetSchedulerScroll,
  selectShadOption,
  setZoom,
} from './browserTestKit'
import { API, requireStateRows, serverState } from './serverTestState'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const COMPANY_ID = 'a-studio'

type Allocation = {
  id: string
  startDate: string
  endDate: string
  resourceId: string
  activityId: string
  seriesId?: string | null
}

async function openScheduler(page: Page) {
  await openApp(page)
  await setZoom(page, 4)
  await goToSeedWeek(page)
}

async function reloadScheduler(page: Page) {
  await page.reload()
  await page.getByRole('heading', { name: 'Schedule' }).waitFor()
  await setZoom(page, 4)
  await goToSeedWeek(page)
}

async function dayWidth(page: Page) {
  return page.getByTestId('scheduler-day-tier').evaluate((tier) => {
    const monday = tier.querySelector<HTMLElement>('[data-date="2026-06-01"]')
    const tuesday = tier.querySelector<HTMLElement>('[data-date="2026-06-02"]')
    if (!monday || !tuesday) throw new Error('Expected adjacent seed-week day columns')
    return tuesday.getBoundingClientRect().left - monday.getBoundingClientRect().left
  })
}

async function dragByOneDay(page: Page, target: Locator, xOffset: number) {
  await target.scrollIntoViewIfNeeded()
  const box = await boundingBoxOrThrow(target)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + xOffset, y, { steps: 8 })
  await page.mouse.up()
}

async function dragToLane(page: Page, target: Locator, lane: Locator) {
  await lane.scrollIntoViewIfNeeded()
  await target.scrollIntoViewIfNeeded()
  const box = await boundingBoxOrThrow(target)
  const laneBox = await boundingBoxOrThrow(lane)
  const x = box.x + box.width / 2
  await page.mouse.move(x, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, laneBox.y + laneBox.height / 2, { steps: 10 })
  await page.mouse.up()
}

async function persistedAllocations(request: APIRequestContext): Promise<Allocation[]> {
  return requireStateRows(await serverState(request), 'allocations') as unknown as Allocation[]
}

async function allocationFrom(request: APIRequestContext, id: string) {
  return (await persistedAllocations(request)).find((allocation) => allocation.id === id)
}

async function createAllocation(page: Page, startDate = '2026-06-15') {
  await page.getByRole('button', { name: 'Add allocation for Clark Kent' }).click()
  const dialog = page.getByRole('dialog', { name: 'New allocation' })
  await selectShadOption(dialog.getByLabel('Project', { exact: true }), 'p-acme')
  await selectShadOption(dialog.getByRole('combobox', { name: 'Activity', exact: true }), 't-wires')
  await dialog.getByLabel('Start').fill(startDate)
  await dialog.getByLabel(/^End/).fill(startDate)
  await dialog.getByRole('button', { name: 'Save' }).click()
  return page
    .locator('[data-resource-id="r-nike"]')
    .getByTestId('allocation-bar')
    .filter({ hasText: 'Wireframes' })
}

type RecordedRequest = { method: string; path: string; operation?: string | undefined }

function recorded(request: Request): RecordedRequest {
  const path = new URL(request.url()).pathname
  if (!path.endsWith('/planning/mutations')) return { method: request.method(), path }
  const body = request.postDataJSON() as { intent?: { operation?: string } } | null
  return { method: request.method(), path, operation: body?.intent?.operation }
}

function isPlanningRead(method: string, url: string) {
  return method === 'GET' && new URL(url).pathname === `/api/v1/companies/${COMPANY_ID}/planning`
}

function isTypedAllocationWrite({ method, path, operation }: RecordedRequest) {
  return (
    method !== 'GET' &&
    path === `/api/v1/companies/${COMPANY_ID}/planning/mutations` &&
    operation?.startsWith('allocation.') === true
  )
}

function recordRequests(page: Page) {
  const requests: RecordedRequest[] = []
  page.on('request', (request) => requests.push(recorded(request)))
  return requests
}

async function sendRemotePlanningMutation(
  request: APIRequestContext,
  intent: Record<string, unknown>
) {
  const planning = await request.get(`${API}/api/v1/companies/${COMPANY_ID}/planning`)
  expect(planning.status()).toBe(200)
  const { revision } = ((await planning.json()) as { data: { revision: number } }).data
  const response = await request.post(`${API}/api/v1/companies/${COMPANY_ID}/planning/mutations`, {
    headers: {
      ...(await masqueradeTokenHeaders(request)),
      'content-type': 'application/json',
    },
    data: { mutationId: crypto.randomUUID(), baseRevision: revision, intent },
  })
  expect(response.status()).toBe(200)
}

async function expectOneTypedWrite(
  page: Page,
  requests: RecordedRequest[],
  gesture: () => Promise<void>,
  persisted: () => Promise<void>
) {
  const start = requests.length
  const written = page.waitForResponse((response) =>
    isTypedAllocationWrite(recorded(response.request()))
  )
  await gesture()
  expect((await written).ok()).toBe(true)
  await persisted()
  const sent = requests.slice(start)
  expect(sent.filter(isTypedAllocationWrite)).toHaveLength(1)
  expect(sent.filter(({ path }) => path === '/api/v1/batch')).toEqual([])
}

async function gestureUndoRedo<T>(
  input: {
    page: Page
    requests: RecordedRequest[]
    stored: () => Promise<Allocation[]>
  },
  gesture: () => Promise<void>,
  project: (allocations: Allocation[]) => T,
  before: T,
  after: T
) {
  const { page, requests, stored } = input
  const settled = (expected: T) => async () => {
    await expect.poll(async () => project(await stored())).toEqual(expected)
  }
  await expectOneTypedWrite(page, requests, gesture, settled(after))
  const undo = page.getByTestId('undo-button')
  await expect(undo).toBeEnabled()
  await expectOneTypedWrite(page, requests, () => undo.click(), settled(before))
  const redo = page.getByTestId('redo-button')
  await expect(redo).toBeEnabled()
  await expectOneTypedWrite(page, requests, () => redo.click(), settled(after))
}

test('same-revision background refresh preserves Undo and Redo for keyboard resize in SQLite', async ({
  page,
  request,
}) => {
  await page.clock.setFixedTime(new Date('2026-06-03T12:00:00'))
  await page.goto('/')
  await page.locator('#main[data-orientation-settled="true"]').waitFor()
  const orientation = page.getByTestId('product-orientation')
  if (await orientation.isVisible())
    await orientation.getByRole('button', { name: 'Got it' }).click()
  await setZoom(page, 4)
  await goToSeedWeek(page)
  await resetSchedulerScroll(page)

  const bar = await createAllocation(page)
  const allocationId = await bar.getAttribute('data-alloc-id')
  expect(allocationId).toBeTruthy()
  await expect(page.getByTestId('undo-button')).toBeEnabled()

  await bar.focus()
  await expect(bar).toBeFocused()
  const resize = page.waitForResponse((response) =>
    isTypedAllocationWrite(recorded(response.request()))
  )
  await page.keyboard.press('Shift+ArrowRight')
  expect((await resize).status()).toBe(200)
  await expect(bar).toHaveAccessibleName(/15 Jun to 16 Jun/)
  await expect
    .poll(async () => allocationFrom(request, allocationId!))
    .toMatchObject({ startDate: '2026-06-15', endDate: '2026-06-16' })

  await page.clock.setFixedTime(new Date('2026-06-03T12:00:31'))
  const refresh = page.waitForResponse((response) =>
    isPlanningRead(response.request().method(), response.url())
  )
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const refreshed = await refresh
  expect(refreshed.status()).toBe(200)
  await refreshed.finished()
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))

  const undo = page.getByTestId('undo-button')
  await expect(undo).toBeEnabled()
  await undo.click()
  await expect(bar).toHaveAccessibleName(/15 Jun to 15 Jun/)
  await expect
    .poll(async () => allocationFrom(request, allocationId!))
    .toMatchObject({ startDate: '2026-06-15', endDate: '2026-06-15' })

  const redo = page.getByTestId('redo-button')
  await expect(redo).toBeEnabled()
  await redo.click()
  await expect
    .poll(async () => allocationFrom(request, allocationId!))
    .toMatchObject({ startDate: '2026-06-15', endDate: '2026-06-16' })
})

test('two moves of one booking are taken back by two Undos and reapplied by two Redos', async ({
  page,
  request,
}) => {
  await openScheduler(page)
  const requests = recordRequests(page)
  const bar = await createAllocation(page)
  const allocationId = await bar.getAttribute('data-alloc-id')
  expect(allocationId).toBeTruthy()
  const startsOn = (startDate: string) => async () => {
    await expect
      .poll(async () => (await allocationFrom(request, allocationId!))?.startDate)
      .toBe(startDate)
  }
  await startsOn('2026-06-15')()
  const width = await dayWidth(page)
  const undo = page.getByTestId('undo-button')
  const redo = page.getByTestId('redo-button')

  for (const startDate of ['2026-06-16', '2026-06-17']) {
    await expectEditableBar(bar)
    await expectOneTypedWrite(
      page,
      requests,
      () => dragByOneDay(page, bar, width),
      startsOn(startDate)
    )
  }
  for (const [button, startDate] of [
    [undo, '2026-06-16'],
    [undo, '2026-06-15'],
    [redo, '2026-06-16'],
    [redo, '2026-06-17'],
  ] as const) {
    await expect(button).toBeEnabled()
    await expectOneTypedWrite(page, requests, () => button.click(), startsOn(startDate))
  }
})

test('Undo returns a booking to its first person after a closure covers its start', async ({
  page,
  request,
}) => {
  await openScheduler(page)
  const requests = recordRequests(page)
  const allocationId = await (await createAllocation(page)).getAttribute('data-alloc-id')
  expect(allocationId).toBeTruthy()
  const bar = page.locator(`[data-testid="allocation-bar"][data-alloc-id="${allocationId}"]`)
  const placedOn = (resourceId: string) => async () => {
    await expect
      .poll(async () => {
        const stored = await allocationFrom(request, allocationId!)
        return stored && [stored.resourceId, stored.startDate]
      })
      .toEqual([resourceId, '2026-06-15'])
  }
  await expectOneTypedWrite(
    page,
    requests,
    () => dragToLane(page, bar, page.locator('[data-resource-id="r-alex"]')),
    placedOn('r-alex')
  )

  await page.getByRole('link', { name: 'Time off' }).click()
  await page.getByRole('button', { name: 'Add closure' }).click()
  const closure = page.getByRole('dialog', { name: 'Add closure' })
  await closure.getByLabel('Name').fill('Founders day')
  await closure.getByLabel('Start').fill('2026-06-15')
  await closure.getByLabel('End').fill('2026-06-15')
  await closure.getByRole('button', { name: 'Save' }).click()
  await expect(closure).toBeHidden()

  await page.getByRole('link', { name: 'Schedule' }).click()
  const undo = page.getByTestId('undo-button')
  await expect(undo).toBeEnabled()
  await expectOneTypedWrite(page, requests, () => undo.click(), placedOn('r-nike'))
})

test('remote allocation update and deletion sync live via SSE without a toast and invalidate local history', async ({
  page,
  request,
}) => {
  await openScheduler(page)
  const bar = await createAllocation(page)
  const allocationId = await bar.getAttribute('data-alloc-id')
  expect(allocationId).toBeTruthy()
  await expect
    .poll(async () => (await allocationFrom(request, allocationId!))?.startDate)
    .toBe('2026-06-15')
  await expect(page.getByTestId('undo-button')).toBeEnabled()

  // Another session moves the booking; SSE broadcasts the new revision so this open tab refreshes
  // immediately without a toast and clears stale local history.
  await sendRemotePlanningMutation(request, {
    operation: 'allocation.update',
    id: allocationId,
    changes: { startDate: '2026-06-18', endDate: '2026-06-18' },
  })
  await expect(bar).toHaveAttribute('aria-label', /18 Jun to 18 Jun/)
  await expect(page.locator('[data-slot="toast"]:visible')).toHaveCount(0)
  await expect(page.getByTestId('undo-button')).toBeDisabled()
  await expect(page.getByTestId('redo-button')).toBeDisabled()

  // Build fresh local history via keyboard resize, then delete remotely via SSE.
  await expectEditableBar(bar)
  await bar.focus()
  const resize = page.waitForResponse((response) =>
    isTypedAllocationWrite(recorded(response.request()))
  )
  await page.keyboard.press('Shift+ArrowRight')
  expect((await resize).status()).toBe(200)
  await expect(page.getByTestId('undo-button')).toBeEnabled()

  const refresh = page.waitForResponse((response) =>
    isPlanningRead(response.request().method(), response.url())
  )
  await sendRemotePlanningMutation(request, {
    operation: 'allocation.delete',
    id: allocationId,
  })
  const refreshed = await refresh
  expect(refreshed.status()).toBe(200)
  expect(new URL(refreshed.url()).searchParams.has('ifRevision')).toBe(true)
  expect(((await refreshed.json()) as { data: { content: string } }).data.content).toBe('full')
  await refreshed.finished()
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))

  await expect(bar).toHaveCount(0)
  await expect(page.getByTestId('undo-button')).toBeDisabled()
  await expect(page.getByTestId('redo-button')).toBeDisabled()
  const requests = recordRequests(page)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(bar).toHaveCount(0)
  expect(await allocationFrom(request, allocationId!)).toBeUndefined()
  await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
  expect(requests.filter(isTypedAllocationWrite)).toEqual([])
})

test('a refused scheduler write (403) keeps the schedule and history visible and does not persist', async ({
  page,
  request,
}) => {
  await openScheduler(page)
  const bar = await createAllocation(page)
  const allocationId = await bar.getAttribute('data-alloc-id')
  expect(allocationId).toBeTruthy()
  await expect
    .poll(async () => (await allocationFrom(request, allocationId!))?.startDate)
    .toBe('2026-06-15')
  const undo = page.getByTestId('undo-button')
  await expect(undo).toBeEnabled()

  await page.route(`**/api/v1/companies/${COMPANY_ID}/planning/mutations`, (route) =>
    isTypedAllocationWrite(recorded(route.request()))
      ? route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({
            errors: [{ code: 'E_AUTHORIZATION_DENIED', message: 'Write refused' }],
          }),
        })
      : route.fallback()
  )
  const requests = recordRequests(page)
  const refused = page.waitForResponse((response) =>
    isTypedAllocationWrite(recorded(response.request()))
  )
  await dragByOneDay(page, bar, await dayWidth(page))
  expect((await refused).status()).toBe(403)

  await expect(page.getByRole('alert').filter({ hasText: /save|persist|refus/i })).toBeVisible()
  await expect(bar).toHaveAttribute('aria-label', /15 Jun to 15 Jun/)
  await expect(undo).toBeEnabled()
  expect(requests.filter(({ path }) => path === '/api/v1/batch')).toEqual([])
  expect(await allocationFrom(request, allocationId!)).toMatchObject({
    startDate: '2026-06-15',
    endDate: '2026-06-15',
  })
})

test('each scheduler gesture is one typed write with Undo and Redo, and reload clears history', async ({
  page,
  request,
}) => {
  await openScheduler(page)
  const requests = recordRequests(page)
  const stored = () => persistedAllocations(request)
  const baselineCount = (await stored()).length
  const harness = { page, requests, stored }
  const count = (allocations: Allocation[]) => allocations.length

  await gestureUndoRedo(
    harness,
    async () => {
      await createAllocation(page)
    },
    count,
    baselineCount,
    baselineCount + 1
  )
  const clarkWireframes = page
    .locator('[data-resource-id="r-nike"]')
    .getByTestId('allocation-bar')
    .filter({ hasText: 'Wireframes' })
  const allocationId = await clarkWireframes.getAttribute('data-alloc-id')
  expect(allocationId).toBeTruthy()
  const bar = page.locator(`[data-testid="allocation-bar"][data-alloc-id="${allocationId}"]`)
  const placement = (allocations: Allocation[]) => {
    const allocation = allocations.find(({ id }) => id === allocationId)
    return allocation && [allocation.startDate, allocation.endDate, allocation.resourceId]
  }

  const width = await dayWidth(page)
  await gestureUndoRedo(
    harness,
    () => dragByOneDay(page, bar, width),
    placement,
    ['2026-06-15', '2026-06-15', 'r-nike'],
    ['2026-06-16', '2026-06-16', 'r-nike']
  )
  await gestureUndoRedo(
    harness,
    () => dragByOneDay(page, bar.getByTestId('resize-end'), width),
    placement,
    ['2026-06-16', '2026-06-16', 'r-nike'],
    ['2026-06-16', '2026-06-17', 'r-nike']
  )
  await gestureUndoRedo(
    harness,
    () => dragToLane(page, bar, page.locator('[data-resource-id="r-alex"]')),
    placement,
    ['2026-06-16', '2026-06-17', 'r-nike'],
    ['2026-06-16', '2026-06-17', 'r-alex']
  )
  await gestureUndoRedo(
    harness,
    async () => {
      await bar.click()
      await page
        .getByRole('dialog', { name: 'Edit allocation' })
        .getByRole('button', { name: 'Duplicate' })
        .click()
    },
    count,
    baselineCount + 1,
    baselineCount + 2
  )
  await gestureUndoRedo(
    harness,
    async () => {
      await page.getByRole('button', { name: 'Add allocation for Clark Kent' }).click()
      const dialog = page.getByRole('dialog', { name: 'New allocation' })
      await selectShadOption(dialog.getByLabel('Project', { exact: true }), 'p-acme')
      await selectShadOption(
        dialog.getByRole('combobox', { name: 'Activity', exact: true }),
        't-wires'
      )
      await dialog.getByLabel('Start').fill('2026-06-08')
      await dialog.getByLabel(/^End/).fill('2026-06-08')
      await selectShadOption(dialog.getByRole('combobox', { name: 'Repeat' }), 'weekly')
      await dialog.getByLabel('Repeat until').fill('2026-06-22')
      await dialog.getByRole('button', { name: 'Save' }).click()
    },
    count,
    baselineCount + 2,
    baselineCount + 5
  )
  await gestureUndoRedo(
    harness,
    async () => {
      await bar.click()
      await page
        .getByRole('dialog', { name: 'Edit allocation' })
        .getByRole('button', { name: 'Delete' })
        .click()
      await page
        .getByRole('alertdialog', { name: 'Delete allocation?' })
        .getByRole('button', { name: 'Delete' })
        .click()
    },
    (allocations) => allocations.some(({ id }) => id === allocationId),
    true,
    false
  )
  expect(requests.filter(({ path }) => path === '/api/v1/batch')).toEqual([])

  await reloadScheduler(page)
  await expect(bar).toHaveCount(0)
  expect(await stored()).toHaveLength(baselineCount + 4)
  await expect(page.getByTestId('undo-button')).toBeDisabled()
  await expect(page.getByTestId('redo-button')).toBeDisabled()
})

test('rapid consecutive scheduler drags queue sequentially with zero snap-back and persist in order', async ({
  page,
  request,
}) => {
  const firstId = crypto.randomUUID()
  const secondId = crypto.randomUUID()
  for (const [id, date] of [
    [firstId, '2026-06-15'],
    [secondId, '2026-06-22'],
  ] as const) {
    await sendRemotePlanningMutation(request, {
      operation: 'allocation.create',
      allocation: {
        id,
        resourceId: 'r-nike',
        activityId: 't-wires',
        projectId: null,
        startDate: date,
        endDate: date,
        hoursPerDay: 8,
        status: 'confirmed',
      },
    })
  }

  await openScheduler(page)
  const firstBar = page.locator(`[data-testid="allocation-bar"][data-alloc-id="${firstId}"]`)
  const secondBar = page.locator(`[data-testid="allocation-bar"][data-alloc-id="${secondId}"]`)
  await expectEditableBar(firstBar)
  await expectEditableBar(secondBar)

  let releaseFirst!: () => void
  const firstGate = new Promise<void>((resolve) => {
    releaseFirst = resolve
  })
  let firstDispatched!: () => void
  const firstInFlight = new Promise<void>((resolve) => {
    firstDispatched = resolve
  })
  const dispatchedIds: string[] = []
  await page.route(`**/api/v1/companies/${COMPANY_ID}/planning/mutations`, async (route) => {
    const body = route.request().postDataJSON() as {
      intent?: { operation?: string; id?: string }
    } | null
    if (body?.intent?.operation === 'allocation.update' && body.intent.id) {
      dispatchedIds.push(body.intent.id)
      if (body.intent.id === firstId) {
        firstDispatched()
        await firstGate
      }
    }
    await route.continue()
  })

  const width = await dayWidth(page)
  await dragByOneDay(page, firstBar, width)
  await firstInFlight
  await expect(firstBar).toHaveAttribute('aria-label', /16 Jun to 16 Jun/)

  await dragByOneDay(page, secondBar, width)
  await expect(firstBar).toHaveAttribute('aria-label', /16 Jun to 16 Jun/)
  await expect(secondBar).toHaveAttribute('aria-label', /23 Jun to 23 Jun/)
  expect(dispatchedIds).toEqual([firstId])

  releaseFirst()
  await expect
    .poll(async () => (await allocationFrom(request, firstId))?.startDate)
    .toBe('2026-06-16')
  await expect
    .poll(async () => (await allocationFrom(request, secondId))?.startDate)
    .toBe('2026-06-23')
  expect(dispatchedIds).toEqual([firstId, secondId])

  await reloadScheduler(page)
  await expect(firstBar).toHaveAttribute('aria-label', /16 Jun to 16 Jun/)
  await expect(secondBar).toHaveAttribute('aria-label', /23 Jun to 23 Jun/)
})

test('an ended session (401) clears the scheduler cache and history', async ({ page, request }) => {
  await page.clock.setFixedTime(new Date('2026-06-03T12:00:00'))
  await page.goto('/')
  await page.locator('#main[data-orientation-settled="true"]').waitFor()
  const orientation = page.getByTestId('product-orientation')
  if (await orientation.isVisible())
    await orientation.getByRole('button', { name: 'Got it' }).click()
  await setZoom(page, 4)
  await goToSeedWeek(page)
  await resetSchedulerScroll(page)

  const bar = await createAllocation(page)
  const allocationId = await bar.getAttribute('data-alloc-id')
  expect(allocationId).toBeTruthy()
  await expect
    .poll(async () => (await allocationFrom(request, allocationId!))?.startDate)
    .toBe('2026-06-15')
  await expect(page.getByTestId('undo-button')).toBeEnabled()

  revokeTestSessions(BOOTSTRAP_ADMIN.email)
  await page.context().clearCookies()
  expect((await page.request.get(`${API}/api/v1/companies/${COMPANY_ID}/planning`)).status()).toBe(
    401
  )
  await page.clock.setFixedTime(new Date('2026-06-03T12:00:31'))
  const read = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/v1/bootstrap'
  )
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const body = (await (await read).json()) as { data?: { session?: { authenticated?: boolean } } }
  expect(body.data?.session?.authenticated).toBe(false)

  await expect(page.getByTestId('allocation-bar')).toHaveCount(0)
  await expect(page.locator('[data-testid="undo-button"]:enabled')).toHaveCount(0)
  await expect(page.locator('[data-testid="redo-button"]:enabled')).toHaveCount(0)
})
