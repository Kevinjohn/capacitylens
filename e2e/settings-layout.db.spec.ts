import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './dbFixtures'
import type { Page } from './dbFixtures'
import { changeCompanySetting, disableCssMotion, openApp } from './browserTestKit'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const groups = ['Company setup', 'Scheduling features', 'My display', 'Data and support']
const disclosures = ['Import and export']

async function assertAccessible(page: Page) {
  await disableCssMotion(page)
  const result = await new AxeBuilder({ page }).analyze()
  const blocking = result.violations.filter((violation) =>
    ['serious', 'critical'].includes(violation.impact ?? '')
  )
  expect(
    blocking,
    JSON.stringify(
      blocking.map(({ id, nodes }) => ({ id, nodes })),
      null,
      2
    )
  ).toEqual([])
}

async function assertReflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    main: (() => {
      const main = document.querySelector('main')!
      return main.scrollWidth - main.clientWidth
    })(),
  }))
  expect(overflow.document).toBeLessThanOrEqual(1)
  expect(overflow.main).toBeLessThanOrEqual(1)
  const switches = await page.getByRole('switch').all()
  for (const control of switches) {
    const target = await control.boundingBox()
    expect(target).not.toBeNull()
    expect(target!.width).toBeGreaterThanOrEqual(24)
    expect(target!.height).toBeGreaterThanOrEqual(24)
  }
  for (const name of ['Scheduling input', 'Date format', 'Overview access', 'Theme']) {
    const control = page.getByRole('radiogroup', { name })
    if ((await control.count()) === 0) continue
    const box = await control.boundingBox()
    const row = await control.locator('xpath=..').boundingBox()
    expect(box).not.toBeNull()
    expect(row).not.toBeNull()
    expect(box!.width).toBeGreaterThanOrEqual(row!.width - 2)
  }
}

async function assertWorkingDays(page: Page) {
  const group = page.getByRole('group', { name: 'Company working days' })
  await expect(group).toBeVisible()
  const weekdays = group.getByRole('checkbox')
  await expect(weekdays).toHaveCount(7)
  const labels = group.locator('label')
  await expect(labels).toHaveCount(7)
  await expect(labels).toHaveText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  const box = await group.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
  for (const label of await labels.all()) {
    const target = await label.boundingBox()
    expect(target).not.toBeNull()
    expect(target!.width).toBeGreaterThanOrEqual(48)
    expect(target!.height).toBeGreaterThanOrEqual(48)
  }
  const saturdayLabel = group.getByText('Sat', { exact: true })
  await changeCompanySetting(page, () => saturdayLabel.click())
  const saturdayCheckbox = group.getByRole('checkbox', { name: 'Saturday' })
  await expect(saturdayCheckbox).toBeChecked()
  await changeCompanySetting(page, () => saturdayCheckbox.press('Space'))
  await expect(saturdayCheckbox).not.toBeChecked()
}

for (const width of [1280, 390, 320]) {
  test(
    `Settings groups reflow and remain accessible at ${width}px, closed and expanded`,
    { tag: '@engine' },
    async ({ page }) => {
      // Four full-page axe scans cover the closed and expanded content, so this case needs a longer timeout.
      test.setTimeout(60_000)
      await page.setViewportSize({ width, height: 900 })
      // The portrait hint has its own coverage; exercise Settings underneath it here.
      if (width < 600) {
        await page.addInitScript(() =>
          sessionStorage.setItem('capacitylens/rotateHintDismissed', '1')
        )
      }
      await openApp(page, '/settings')
      await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
      const tablist = page.getByRole('tablist', { name: 'Settings sections' })
      await expect(page.getByRole('heading', { name: 'Settings', exact: true })).not.toBeFocused()
      for (const name of groups) {
        const tab = tablist.getByRole('tab', { name, exact: true })
        await tab.click()
        await expect(tab).toHaveAttribute('aria-selected', 'true')
        await expect(tab).toBeFocused()
        await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(name)
        await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
        await assertReflow(page)
        await assertAccessible(page)
        if (name === 'Company setup') await assertWorkingDays(page)
        if (name === 'Data and support') {
          for (const disclosureName of disclosures) {
            const trigger = page.getByRole('button', { name: disclosureName, exact: true })
            await expect(trigger).toHaveAttribute('aria-expanded', 'false')
            await trigger.focus()
            await page.keyboard.press('Enter')
            await expect(trigger).toHaveAttribute('aria-expanded', 'true')
            await assertReflow(page)
            await assertAccessible(page)
          }
        }
      }
      await expect(page.getByRole('heading', { name: 'Device data' })).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Deleted items' })).toHaveCount(0)
    }
  )
}

test('Settings tabs preserve browser back and forward navigation', async ({ page }) => {
  await openApp(page, '/settings')
  const tablist = page.getByRole('tablist', { name: 'Settings sections' })
  const companySetup = tablist.getByRole('tab', { name: 'Company setup', exact: true })
  const scheduling = tablist.getByRole('tab', { name: 'Scheduling features', exact: true })
  await scheduling.click()
  await expect(scheduling).toBeFocused()
  await expect(page).toHaveURL(/\/settings#scheduling-features$/)
  await expect(page.getByRole('region', { name: 'Scheduling features' })).toBeVisible()

  await page.goBack()
  await expect(companySetup).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('region', { name: 'Company setup' })).toBeVisible()

  await page.goForward()
  await expect(scheduling).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('region', { name: 'Scheduling features' })).toBeVisible()
})

test(
  'Settings working-day controls remain accessible in light and dark themes',
  { tag: '@engine' },
  async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openApp(page, '/settings')
    await page.getByRole('tab', { name: 'My display', exact: true }).click()
    await page.getByRole('radio', { name: 'Light', exact: true }).click()
    await assertAccessible(page)

    await page.getByRole('radio', { name: 'Dark', exact: true }).click()
    await assertAccessible(page)

    await page.getByRole('tab', { name: 'Company setup', exact: true }).click()
    await assertWorkingDays(page)
    await assertAccessible(page)
  }
)

test(
  'help restores focus and removed maintenance sections stay hidden',
  { tag: '@engine' },
  async ({ page }) => {
    await openApp(page, '/settings')
    await page.getByRole('tab', { name: 'Data and support', exact: true }).click()
    const help = page.getByRole('button', { name: 'About Company details', exact: true })
    await help.focus()
    await page.keyboard.press('Enter')
    const explanation = page.getByRole('dialog', { name: 'Company details', exact: true })
    await expect(explanation).toBeVisible()
    await assertAccessible(page)
    await page.keyboard.press('Escape')
    await expect(explanation).toBeHidden()
    await expect(help).toBeFocused()
    await expect(page.getByRole('heading', { name: 'Device data' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Deleted items' })).toHaveCount(0)
  }
)
