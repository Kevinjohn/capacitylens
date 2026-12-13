import { test, expect } from './dbFixtures'
import { openApp, showPlaceholders } from './browserTestKit'

const pages = [
  {
    path: '/timeoff',
    label: 'Time off sections',
    ids: ['company-closures-heading', 'personal-time-off-heading'],
  },
  {
    path: '/activities',
    label: 'Activity sections',
    ids: ['activities-internal', 'activities-allProjects', 'activities-project'],
  },
  {
    path: '/resources',
    label: 'Resource sections',
    ids: ['people-resources', 'placeholder-heading'],
  },
] as const

for (const { path, label, ids } of pages) {
  test(`${label} support keyboard selection, history and direct links @engine`, async ({
    page,
  }) => {
    await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
    if (path === '/resources') {
      await openApp(page, '/settings#scheduling-features')
      await showPlaceholders(page)
    }
    const nav = page.getByRole('navigation', { name: label })
    const all = nav.getByRole('link', { name: 'All', exact: true })
    const [first, second] = ids
    const firstLink = nav.locator(`a[href$="#${first}"]`)
    const secondLink = nav.locator(`a[href$="#${second}"]`)
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 })
      await openApp(page, path)
      await expect(nav.getByRole('link')).toHaveCount(ids.length + 1)
      await expect(all).toHaveAttribute('aria-current', 'location')
      for (const id of ids) await expect(page.locator(`#${id}`)).toBeVisible()

      await firstLink.press('Enter')
      await expect(page).toHaveURL(new RegExp(`${path}#${first}$`))
      await expect(page.locator(`#${first}`)).toBeFocused()
      await expect(firstLink).toHaveAttribute('aria-current', 'location')
      await expect(nav.locator('[aria-current]')).toHaveCount(1)
      for (const id of ids.slice(1)) await expect(page.locator(`#${id}`)).toBeHidden()

      await secondLink.click()
      await expect(page.locator(`#${second}`)).toBeVisible()
      await expect(page.locator(`#${first}`)).toBeHidden()
      await page.goBack()
      await expect(firstLink).toHaveAttribute('aria-current', 'location')
      await expect(page.locator(`#${first}`)).toBeVisible()
      await page.goForward()
      await expect(secondLink).toHaveAttribute('aria-current', 'location')

      await page.reload()
      await expect(page.locator(`#${second}`)).toBeFocused()
      await expect(page.locator(`#${first}`)).toBeHidden()
      await expect(nav).toBeInViewport()
      await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width)
      await all.click()
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(all).toHaveAttribute('aria-current', 'location')
      for (const id of ids) await expect(page.locator(`#${id}`)).toBeVisible()
    }
  })
}

test('Team sections show the current view at phone width without changing the address', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('capacitylens/rotateHintDismissed', '1'))
  await page.setViewportSize({ width: 320, height: 740 })
  await openApp(page, '/team')
  const sections = page.getByRole('group', { name: 'Member management' })
  for (const name of ['Invitations', 'Waiting for approval', 'Members']) {
    const button = sections.getByRole('button', { name, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(sections.locator('[aria-pressed=true]')).toHaveCount(1)
    await expect(page).toHaveURL(/\/team$/)
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
  }
})
