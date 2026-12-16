import { test } from '@japa/runner'
import type { Activity, Resource } from '@capacitylens/shared/types/entities'
import {
  assertActivityProjectAllowsDependents,
  assertResourceProjectAllowsDependents,
} from '#services/planning/assertions/dependents'
import {
  A1,
  captureFailure,
  makeActivity,
  makePerson,
  makePlaceholder,
} from '#tests/helpers/planning/assertion_test_kit'
import {
  activityDependents,
  allProjectsActivity,
  makeDependentData as makeData,
  pass,
  placeholderDependents,
  work,
  type EditRow,
} from '#tests/helpers/planning/dependents_cases'

test.group('assertResourceProjectAllowsDependents', () => {
  const p1Placeholder = makePlaceholder('r1', 'p1')
  const p2Placeholder = makePlaceholder('r1', 'p2')
  const bound = makeData({ resources: [p1Placeholder], allocations: [work('r1', 't1')] })
  const misbound = makeData({ resources: [p2Placeholder], allocations: [work('r1', 't1')] })
  const rows: EditRow<Resource>[] = [
    [
      'refuses a rebind that newly invalidates work',
      placeholderDependents,
      bound,
      { id: 'r1', merged: p2Placeholder, existing: p1Placeholder },
    ],
    [
      'treats an omitted existing row as previously valid',
      placeholderDependents,
      bound,
      { id: 'r1', merged: p2Placeholder },
    ],
    [
      'skips the check when the bound project is unchanged',
      pass,
      bound,
      { id: 'r1', merged: p1Placeholder, existing: p1Placeholder },
    ],
    [
      'tolerates work that was already invalid',
      pass,
      misbound,
      { id: 'r1', merged: makePlaceholder('r1', 'p3'), existing: p2Placeholder },
    ],
    [
      'accepts an edit that repairs invalid work',
      pass,
      misbound,
      { id: 'r1', merged: p1Placeholder, existing: p2Placeholder },
    ],
    [
      'does not make an unrelated edit the repair boundary',
      pass,
      misbound,
      { id: 'r1', merged: p2Placeholder, existing: p2Placeholder },
    ],
    [
      'skips an allocation whose activity no longer resolves',
      pass,
      makeData({ resources: [p1Placeholder], allocations: [work('r1', 'ghost')] }),
      { id: 'r1', merged: p2Placeholder, existing: p1Placeholder },
    ],
    [
      'allows a rebind when the placeholder only owns project-less work',
      pass,
      makeData({
        resources: [p1Placeholder],
        activities: [allProjectsActivity('shared')],
        allocations: [work('r1', 'shared')],
      }),
      { id: 'r1', merged: p2Placeholder, existing: p1Placeholder },
    ],
    [
      'refuses a rebind with all-projects work attributed to the bound project',
      placeholderDependents,
      makeData({
        resources: [p1Placeholder],
        activities: [allProjectsActivity('shared')],
        allocations: [{ ...work('r1', 'shared'), projectId: 'p1' }],
      }),
      { id: 'r1', merged: p2Placeholder, existing: p1Placeholder },
    ],
  ]
  for (const [title, expected, data, { id, merged, existing }] of rows) {
    test(title, ({ assert }) => {
      assert.deepEqual(
        captureFailure(() =>
          assertResourceProjectAllowsDependents({
            data,
            companyId: A1,
            resourceId: id,
            merged,
            existing,
          })
        ),
        expected
      )
    })
  }
})

test.group('assertActivityProjectAllowsDependents', () => {
  const onP1 = makeActivity('t1')
  const onP2 = makeActivity('t1', { projectId: 'p2' })
  const bound = makeData({
    resources: [makePlaceholder('r1', 'p1')],
    allocations: [work('r1', 't1')],
  })
  const shared = allProjectsActivity('shared')
  const sharedAttributed = makeData({
    resources: [makePlaceholder('r1', 'p1')],
    activities: [shared],
    allocations: [{ ...work('r1', 'shared'), projectId: 'p1' }],
  })
  const peopleOnly = makeActivity('project-work')
  const placeholderOnly = makeActivity('placeholder-work')
  const mixed = makeData({
    resources: [makePerson('person'), makePlaceholder('r1', 'p1')],
    activities: [peopleOnly, placeholderOnly],
    allocations: [work('person', 'project-work'), work('r1', 'placeholder-work')],
  })
  const misassigned = makeData({
    activities: [onP2],
    resources: [makePlaceholder('r1', 'p1')],
    allocations: [work('r1', 't1')],
  })
  const rows: EditRow<Activity>[] = [
    [
      'refuses moving work a placeholder owns',
      activityDependents,
      bound,
      { id: 't1', merged: onP2, existing: onP1 },
    ],
    [
      'treats an omitted existing row as previously valid',
      activityDependents,
      bound,
      { id: 't1', merged: onP2 },
    ],
    ['skips an unchanged edit', pass, bound, { id: 't1', merged: onP1, existing: onP1 }],
    [
      'tolerates work that was already invalid',
      pass,
      misassigned,
      { id: 't1', merged: makeActivity('t1', { projectId: 'p3' }), existing: onP2 },
    ],
    [
      'does not make an unrelated edit the repair boundary',
      pass,
      makeData({ resources: [makePlaceholder('r1', 'p2')], allocations: [work('r1', 't1')] }),
      { id: 't1', merged: onP1, existing: onP1 },
    ],
    [
      'skips an unchanged edit even when a legacy attribution would be stripped',
      pass,
      makeData({
        resources: [makePlaceholder('r1', 'p2')],
        allocations: [{ ...work('r1', 't1'), projectId: 'p2' }],
      }),
      { id: 't1', merged: onP1, existing: onP1 },
    ],
    [
      'skips an allocation whose resource no longer resolves',
      pass,
      makeData({ allocations: [work('ghost', 't1')] }),
      { id: 't1', merged: onP2, existing: onP1 },
    ],
    [
      'validates the post-clear project when all-projects work becomes project work',
      activityDependents,
      sharedAttributed,
      { id: 'shared', merged: { ...shared, kind: 'project', projectId: 'p2' }, existing: shared },
    ],
    [
      'allows all-projects work to become internal',
      pass,
      sharedAttributed,
      { id: 'shared', merged: { ...shared, kind: 'internal' }, existing: shared },
    ],
    [
      'allows moving work owned only by people',
      pass,
      mixed,
      { id: 'project-work', merged: { ...peopleOnly, projectId: 'p2' }, existing: peopleOnly },
    ],
    [
      'allows making placeholder work project-less',
      pass,
      mixed,
      {
        id: 'placeholder-work',
        merged: { ...placeholderOnly, kind: 'allProjects', projectId: null },
        existing: placeholderOnly,
      },
    ],
  ]
  for (const [title, expected, data, { id, merged, existing }] of rows) {
    test(title, ({ assert }) => {
      assert.deepEqual(
        captureFailure(() =>
          assertActivityProjectAllowsDependents({
            data,
            companyId: A1,
            activityId: id,
            merged,
            existing,
          })
        ),
        expected
      )
    })
  }
})
