import { test, expect } from './dbFixtures'
import {
  dismissLandscapeHint,
  openApp,
  resetSchedulerScroll,
  selectShadOption,
  setZoom,
} from './browserTestKit'

// Covers the runnable US-ACT-01, US-ACT-03 and US-ACT-04 flows. US-ACT-02 remains manual while
// phase management is hidden.

// Firefox reports subpixel rounding in this dialog: three equal grid segments differed by about
// 1px in one measurement. A 1.5px tolerance catches larger layout shifts without failing on rounding.
const SUBPIXEL_TOLERANCE_PX = 1.5
async function expectEqualFullWidthSegments(
  dialog: import('@playwright/test').Locator,
  field: import('@playwright/test').Locator,
  group: import('@playwright/test').Locator,
  segments: import('@playwright/test').Locator,
  stacked: boolean
) {
  const [fieldBox, groupBox, segmentBoxes] = await Promise.all([
    field.boundingBox(),
    group.boundingBox(),
    segments.evaluateAll((elements) =>
      elements.map((element) => {
        const bounds = element.getBoundingClientRect()
        return {
          width: bounds.width,
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
        }
      })
    ),
  ])
  expect(fieldBox).not.toBeNull()
  expect(groupBox).not.toBeNull()
  expect(segmentBoxes).toHaveLength(3)
  expect(
    Math.max(...segmentBoxes.map(({ width }) => width)) -
      Math.min(...segmentBoxes.map(({ width }) => width))
  ).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE_PX)
  for (const segment of segmentBoxes)
    expect(segment.scrollWidth).toBeLessThanOrEqual(segment.clientWidth)
  if (stacked) {
    expect(Math.abs(groupBox!.x - fieldBox!.x)).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE_PX)
    expect(Math.abs(groupBox!.width - fieldBox!.width)).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE_PX)
  } else {
    const projectBox = await dialog.getByLabel('Project').boundingBox()
    expect(projectBox).not.toBeNull()
    expect(Math.abs(groupBox!.x - projectBox!.x)).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE_PX)
    expect(Math.abs(groupBox!.width - projectBox!.width)).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE_PX)
    const controlStart = (groupBox!.x - fieldBox!.x) / fieldBox!.width
    const controlShare = groupBox!.width / fieldBox!.width
    expect(controlStart).toBeGreaterThan(0.24)
    expect(controlStart).toBeLessThan(0.32)
    expect(controlShare).toBeGreaterThan(0.68)
    expect(controlShare).toBeLessThan(0.76)
  }
}

test(
  'fills the Activity kind control with equal segments without changing its interactions',
  { tag: '@engine' },
  async ({ page }) => {
    await openApp(page, '/activities')
    await page.getByRole('button', { name: 'Add activity' }).click()

    const dialog = page.getByRole('dialog', { name: 'Add activity' })
    const group = dialog.getByRole('radiogroup', { name: 'Activity kind' })
    const segments = group.getByRole('radio')
    const field = group.locator('xpath=ancestor::*[@data-product-layout="label-control"][1]')

    await expect(segments).toHaveText(['Internal', 'All projects', 'Project-specific'])
    await expectEqualFullWidthSegments(dialog, field, group, segments, false)
    await selectShadOption(dialog.getByLabel('Project'), 'p-acme')
    await expect(dialog.getByLabel('Project')).toBeFocused()

    const projectSpecific = dialog.getByRole('radio', { name: 'Project-specific' })
    const crossProject = dialog.getByRole('radio', { name: 'All projects' })
    await projectSpecific.focus()
    await page.keyboard.press('ArrowLeft')
    await expect(crossProject).toBeFocused()
    await page.keyboard.press('Space')
    await expect(crossProject).toHaveAttribute('aria-checked', 'true')
    await expect(dialog.getByLabel('Project')).toHaveCount(0)

    await projectSpecific.click()
    await expect(projectSpecific).toHaveAttribute('aria-checked', 'true')
    await expect(dialog.getByLabel('Project')).toContainText('Select project')

    await dismissLandscapeHint(page)
    await expectEqualFullWidthSegments(dialog, field, group, segments, true)
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 360)

    await dialog.getByRole('radio', { name: 'Internal' }).click()
    await expect(dialog.getByRole('radio', { name: 'Internal' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    await expect(dialog.getByLabel('Project')).toHaveCount(0)
  }
)

test('adds an internal, an all-projects, and a project-specific activity into their three sections', async ({
  page,
}) => {
  await openApp(page, '/activities')

  await page.getByRole('button', { name: 'Add activity' }).click()
  await expect(
    page.getByRole('radiogroup', { name: 'Activity kind' }).getByRole('radio')
  ).toHaveText(['Internal', 'All projects', 'Project-specific'])
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Internal sync')
  await page.getByRole('radio', { name: 'Internal' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page
      .getByTestId('internal-activities')
      .getByTestId('activity-row')
      .filter({ hasText: 'Internal sync' })
  ).toBeVisible()

  await page.getByRole('button', { name: 'Add activity' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Discovery workshop')
  await page.getByRole('radio', { name: 'All projects' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page
      .getByTestId('cross-project-activities')
      .getByTestId('activity-row')
      .filter({ hasText: 'Discovery workshop' })
  ).toBeVisible()

  await page.getByRole('button', { name: 'Add activity' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Spec review')
  await selectShadOption(page.getByLabel('Project'), 'p-acme')
  await page.getByRole('button', { name: 'Save' }).click()
  const projectActivities = page.getByTestId('project-specific-activities')
  await expect(
    projectActivities.getByRole('heading', { name: 'Queen Consolidated', level: 3 })
  ).toBeVisible()
  await expect(
    projectActivities.getByRole('heading', { name: 'Project Watchtower', level: 4 })
  ).toBeVisible()
  await expect(
    projectActivities.getByTestId('activity-row').filter({ hasText: 'Spec review' })
  ).toBeVisible()
})

test('groups and sorts project activities by client, project, then activity', async ({ page }) => {
  await openApp(page, '/activities')
  const section = page.getByTestId('project-specific-activities')

  await expect(section.getByRole('heading', { level: 3 })).toHaveText([
    'LexCorp',
    'Queen Consolidated',
  ])
  await expect(section.getByRole('heading', { level: 4 })).toHaveText([
    'Metropolis Rebrand',
    'Project Watchtower',
  ])
  await expect(section.getByTestId('activity-row')).toHaveText([
    'Brand System',
    'CMS Review',
    'Visual Design',
    'Wireframes',
  ])
  await expect(section.getByText('LexCorp', { exact: true })).toHaveCount(1)
  await expect(section.getByText('Metropolis Rebrand', { exact: true })).toHaveCount(1)
})

test('edits an activity name', async ({ page }) => {
  await openApp(page, '/activities')
  await page
    .getByTestId('activity-row')
    .filter({ hasText: 'CMS Review' })
    .getByRole('button', { name: /^Edit / })
    .click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('CMS Build')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('activity-row').filter({ hasText: 'CMS Build' })).toBeVisible()
})

test(
  'archives an activity and hides its allocation bars, and restoring brings them back',
  { tag: '@engine' },
  async ({ page }) => {
    await openApp(page)
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    await expect(page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' })).toBeVisible()

    await page.getByRole('link', { name: 'Activities' }).click()
    await page
      .getByTestId('activity-row')
      .filter({ hasText: 'Wireframes' })
      .getByRole('button', { name: 'Archive Wireframes' })
      .click()
    await page
      .getByRole('alertdialog', { name: 'Archive activity?' })
      .getByRole('button', { name: 'Archive' })
      .click()
    await expect(page.getByTestId('activity-row').filter({ hasText: 'Wireframes' })).toHaveCount(0)

    await page.getByRole('link', { name: 'Schedule' }).click()
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    await expect(page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' })).toHaveCount(
      0
    )

    // Restoring the archived activity brings both the activity row and its scheduled bars back.
    await page.getByRole('link', { name: 'Activities' }).click()
    await page.getByRole('tab', { name: 'Archived', exact: true }).click()
    const archivedSection = page.getByTestId('archived-activities-section')
    await archivedSection
      .getByTestId('archived-row')
      .filter({ hasText: 'Wireframes' })
      .getByRole('button', { name: 'Restore Wireframes' })
      .click()
    await expect(page.getByTestId('activity-row').filter({ hasText: 'Wireframes' })).toBeVisible()

    await page.getByRole('link', { name: 'Schedule' }).click()
    await setZoom(page, 4)
    await resetSchedulerScroll(page)
    await expect(page.getByTestId('allocation-bar').filter({ hasText: 'Wireframes' })).toBeVisible()
  }
)
