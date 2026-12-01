import { test, expect } from './dbFixtures'
import type { APIRequestContext, Locator, Page } from './dbFixtures'
import { holdRequestsUntilReleased } from './failRequestsUntilReleased'
import { serverState, requireStateRows } from './serverTestState'
import {
  boundingBoxOrThrow as box,
  expectEditableBar,
  isPlanningMutation,
  openApp,
  setZoom,
} from './browserTestKit'

const MUTATIONS = '**/api/v1/companies/*/planning/mutations'

async function readAllocation(request: APIRequestContext, id: string) {
  return requireStateRows(await serverState(request), 'allocations').find((row) => row.id === id)
}

function readStartDate(row: Awaited<ReturnType<typeof readAllocation>>): unknown {
  return row && 'startDate' in row ? row.startDate : undefined
}

/** Drags Brand System later along its lane while its save is held, and returns what the test
 * compares against: the bar, its id, its confirmed position and its in-flight position. */
async function dragWhileHeld(page: Page) {
  await openApp(page)
  await setZoom(page, 4)
  const bar = page.getByTestId('allocation-bar').filter({ hasText: 'Brand System' })
  await expectEditableBar(bar)
  const id = await bar.getAttribute('data-alloc-id')
  if (!id) throw new Error('Brand System has no allocation id')
  const gate = await holdRequestsUntilReleased(page, MUTATIONS, (request) =>
    isPlanningMutation(request, 'allocation.update')
  )
  const before = await box(bar)
  const y = before.y + before.height / 2
  await page.mouse.move(before.x + before.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 240, y, { steps: 8 })
  await page.mouse.up()
  await expect.poll(gate.held).toBe(1)
  return { bar, id, gate, before }
}

async function expectPendingAtTarget(bar: Locator, before: { x: number }) {
  await expect(bar).toHaveAttribute('data-pending', 'true')
  const target = await box(bar)
  expect(target.x).toBeGreaterThan(before.x + 20)
  return target
}

test.describe('Scheduler pending write overlay', () => {
  test('a held move shows at its target at once and stays there when the server commits it', async ({
    page,
    request,
  }) => {
    const { bar, id, gate, before } = await dragWhileHeld(page)
    const confirmed = await readAllocation(request, id)
    const target = await expectPendingAtTarget(bar, before)

    const committed = page.waitForResponse((response) =>
      isPlanningMutation(response.request(), 'allocation.update')
    )
    await gate.release()
    expect((await committed).status()).toBe(200)

    await expect(bar).not.toHaveAttribute('data-pending')
    expect((await box(bar)).x).toBeCloseTo(target.x, 0)
    expect(readStartDate(confirmed)).toEqual(expect.any(String))
    expect(readStartDate(await readAllocation(request, id))).not.toBe(readStartDate(confirmed))
  })

  test('a held move returns to its confirmed place when the server refuses a stale revision', async ({
    page,
    request,
  }) => {
    const { bar, id, gate, before } = await dragWhileHeld(page)
    const confirmed = await readAllocation(request, id)
    await expectPendingAtTarget(bar, before)

    await gate.release({
      status: 409,
      body: { errors: [{ code: 'E_STALE_REVISION', message: 'The planning revision changed.' }] },
    })

    await expect(bar).not.toHaveAttribute('data-pending')
    await expect.poll(async () => (await box(bar)).x).toBeCloseTo(before.x, 0)
    expect(await readAllocation(request, id)).toEqual(confirmed)
  })

  test('a held move returns to its confirmed place and explains a validation refusal', async ({
    page,
    request,
  }) => {
    const { bar, id, gate, before } = await dragWhileHeld(page)
    const confirmed = await readAllocation(request, id)
    await expectPendingAtTarget(bar, before)

    await gate.release({
      status: 422,
      body: { errors: [{ message: 'Gotham Rebrand cannot take this booking.' }] },
    })

    await expect(
      page
        .locator('[data-slot="toast"]:visible')
        .getByText('Gotham Rebrand cannot take this booking.')
    ).toBeVisible()
    await expect(bar).not.toHaveAttribute('data-pending')
    await expect.poll(async () => (await box(bar)).x).toBeCloseTo(before.x, 0)
    expect(await readAllocation(request, id)).toEqual(confirmed)
  })
})
