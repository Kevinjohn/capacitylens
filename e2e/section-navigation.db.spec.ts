import { test, expect } from './dbFixtures'
import { holdRequestsUntilReleased } from './failRequestsUntilReleased'
import { openApp, showPlaceholders } from './browserTestKit'

const pages = [
  {
    path: '/timeoff',
    label: 'Time off sections',
    tabs: ['All', 'Company closures', 'Personal time off'],
    selectedPanel: ['company-closures-heading', 'personal-time-off-heading'],
  },
  {
    path: '/activities',
    label: 'Activity sections',
    tabs: ['All', 'Internal activities', 'All-projects activities', 'Project-specific activities'],
    selectedPanel: ['activities-internal', 'activities-allProjects', 'activities-project'],
  },
  {
    path: '/resources',
    label: 'Resource sections',
    tabs: ['All', 'People', 'Placeholders'],
    selectedPanel: ['people-resources', 'placeholder-heading'],
  },
] as const

for (const { path, label, tabs, selectedPanel } of pages) {
  test(`${label} use tabs, preserve their URL hashes and keep focus on selection @engine`, async ({
    page,
  }) => {
    await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
    if (path === '/resources') {
      await openApp(page, '/settings#scheduling-features')
      await showPlaceholders(page)
    }
    await page.setViewportSize({ width: 1280, height: 800 })
    await openApp(page, path)
    const tablist = page.getByRole('tablist', { name: label })
    const all = tablist.getByRole('tab', { name: 'All', exact: true })
    await expect(tablist.getByRole('tab')).toHaveCount(tabs.length)
    await expect(all).toHaveAttribute('aria-selected', 'true')
    expect(await page.evaluate(() => document.activeElement?.matches('h1, h2, h3'))).toBe(false)
    for (const id of selectedPanel) await expect(page.locator(`#${id}`)).toBeVisible()

    const secondTab = tablist.getByRole('tab', { name: tabs[1], exact: true })
    await all.focus()
    await page.keyboard.press('ArrowRight')
    await expect(secondTab).toBeFocused()
    await expect(all).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Enter')
    await expect(secondTab).toHaveAttribute('aria-selected', 'true')
    await expect(secondTab).toBeFocused()
    await expect(page).toHaveURL(new RegExp(`${path}#${selectedPanel[0]}$`))
    await expect(page.locator(`#${selectedPanel[0]}`)).toBeVisible()
    for (const id of selectedPanel.slice(1)) await expect(page.locator(`#${id}`)).toBeHidden()

    const thirdTab = tablist.getByRole('tab', { name: tabs[2], exact: true })
    await thirdTab.click()
    await expect(thirdTab).toHaveAttribute('aria-selected', 'true')
    await expect(thirdTab).toBeFocused()
    await expect(page).toHaveURL(new RegExp(`${path}#${selectedPanel[1]}$`))
    await page.goBack()
    await expect(secondTab).toHaveAttribute('aria-selected', 'true')
    await page.goForward()
    await expect(thirdTab).toHaveAttribute('aria-selected', 'true')

    await page.reload()
    await expect(thirdTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator(`#${selectedPanel[1]}`)).toBeVisible()
    await expect(page.locator(`#${selectedPanel[0]}`)).toBeHidden()
    await all.click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(all).toHaveAttribute('aria-selected', 'true')
    for (const id of selectedPanel) await expect(page.locator(`#${id}`)).toBeVisible()
    await page.setViewportSize({ width: 320, height: 800 })
    await expect(tablist).toBeInViewport()
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
  })
}

test('Team tabs support desktop keyboard selection without changing the address', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
  await page.setViewportSize({ width: 1280, height: 800 })
  await openApp(page, '/team')
  const tablist = page.getByRole('tablist', { name: 'Member management' })
  const members = tablist.getByRole('tab', { name: 'Members', exact: true })
  const invitations = tablist.getByRole('tab', { name: 'Invitations', exact: true })
  const approvals = tablist.getByRole('tab', { name: 'Waiting for approval', exact: true })
  const transfer = tablist.getByRole('tab', { name: 'Transfer ownership', exact: true })
  const audit = tablist.getByRole('tab', { name: 'Audit log', exact: true })
  await expect(tablist.getByRole('tab')).toHaveCount(5)
  await expect(members).toHaveAttribute('aria-selected', 'true')
  expect(await page.evaluate(() => document.activeElement?.matches('h1, h2, h3'))).toBe(false)

  await members.focus()
  await page.keyboard.press('ArrowRight')
  await expect(invitations).toBeFocused()
  await expect(members).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(invitations).toHaveAttribute('aria-selected', 'true')
  await expect(invitations).toBeFocused()
  await expect(page.getByTestId('invites-section')).toBeVisible()
  await expect(page).toHaveURL(/\/team$/)

  await approvals.click()
  await expect(approvals).toHaveAttribute('aria-selected', 'true')
  await expect(approvals).toBeFocused()
  await expect(page).toHaveURL(/\/team$/)

  await page.keyboard.press('ArrowRight')
  await expect(transfer).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(transfer).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/\/team$/)
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 1280)

  await page.keyboard.press('ArrowRight')
  await expect(audit).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(audit).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('company-audit-log')).toBeVisible()
  await expect(page).toHaveURL(/\/team$/)
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 1280)
})

test('Team tabs remain usable at phone width without changing the address', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
  await page.setViewportSize({ width: 320, height: 740 })
  await openApp(page, '/team')
  const tabs = page.getByRole('tablist', { name: 'Member management' })
  for (const name of [
    'Invitations',
    'Waiting for approval',
    'Transfer ownership',
    'Audit log',
    'Members',
  ]) {
    const tab = tabs.getByRole('tab', { name, exact: true })
    await tab.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(tab).toBeFocused()
    await expect(tabs.locator('[aria-selected=true]')).toHaveCount(1)
    await expect(page).toHaveURL(/\/team$/)
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
  }
})

test('activity creation keeps the starting group until a successful change of kind', async ({
  page,
}) => {
  await openApp(page, '/activities')
  const internal = page.getByRole('tab', { name: 'Internal activities' })
  await internal.click()
  const add = page.getByRole('button', { name: 'Add activity' })
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add activity' })
  await expect(dialog.getByRole('radio', { name: 'Internal' })).toBeChecked()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(internal).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/#activities-internal$/)
  await add.click()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Studio review')
  await dialog.getByRole('radio', { name: 'All projects' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('tab', { name: 'All-projects activities' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await expect(page.getByTestId('activity-row').filter({ hasText: 'Studio review' })).toBeVisible()
})

test('resource actions stay in view and Escape preserves the starting group @engine', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await openApp(page, '/settings#scheduling-features')
  await showPlaceholders(page)
  await openApp(page, '/resources#placeholder-heading')
  const add = page.getByRole('button', { name: 'Add resource', exact: true })
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add resource' })
  const save = dialog.getByRole('button', { name: 'Save', exact: true })
  await expect(save).toBeInViewport({ ratio: 1 })
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tab', { name: 'Placeholders' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await add.click()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Dinah Lance')
  await dialog.getByText('Sunday', { exact: true }).scrollIntoViewIfNeeded()
  await expect(save).toBeInViewport({ ratio: 1 })
  await save.click()
  await expect(page.getByTestId('resource-row').filter({ hasText: 'Dinah Lance' })).toBeVisible()
})

test('editing engagement follows the person, but a pending save respects Back', async ({
  page,
}) => {
  await openApp(page, '/settings#scheduling-features')
  await showPlaceholders(page)
  await openApp(page, '/resources')
  await page.getByRole('tab', { name: 'People', exact: true }).click()
  const row = page.getByTestId('resource-row').filter({ hasText: 'Clark Kent' })
  const edit = row.getByRole('button', { name: /^Edit / })
  const dialog = page.getByRole('dialog', { name: 'Edit resource' })
  const save = dialog.getByRole('button', { name: 'Save' })
  await edit.click()
  await dialog.getByRole('radio', { name: 'Supplementary' }).click()
  await save.click()
  await expect(page.getByRole('tab', { name: 'Supplementary' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await expect(row).toBeVisible()

  await page.getByRole('tab', { name: 'Placeholders' }).click()
  await page.getByRole('tab', { name: 'Supplementary' }).click()
  await edit.click()
  await dialog.getByRole('radio', { name: 'Studio' }).click()
  const gate = await holdRequestsUntilReleased(page, '**/api/v1/companies/*/planning/mutations')
  try {
    await save.click()
    await expect.poll(gate.held).toBe(1)
    await page.goBack()
    await expect(page).toHaveURL(/#placeholder-heading$/)
  } finally {
    await gate.release()
  }
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Placeholders' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await page.getByRole('tab', { name: 'People', exact: true }).click()
  await expect(row).toBeVisible()
})
