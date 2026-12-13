import { test, expect } from './dbFixtures'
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
  await expect(tablist.getByRole('tab')).toHaveCount(3)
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
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 1280)
})

test('Team tabs remain usable at phone width without changing the address', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
  await page.setViewportSize({ width: 320, height: 740 })
  await openApp(page, '/team')
  const tabs = page.getByRole('tablist', { name: 'Member management' })
  for (const name of ['Invitations', 'Waiting for approval', 'Members']) {
    const tab = tabs.getByRole('tab', { name, exact: true })
    await tab.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(tab).toBeFocused()
    await expect(tabs.locator('[aria-selected=true]')).toHaveCount(1)
    await expect(page).toHaveURL(/\/team$/)
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
  }
})
