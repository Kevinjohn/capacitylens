import { requireCreated } from '@/test/requireCreated'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeResourceDraft, resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from './useStore'
import { PlanningCacheError } from '@/data/planning/planningErrors'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'

const s = () => useStore.getState()
const personDraft = makeResourceDraft({ name: 'Person', jobTitle: 'Dev', color: '#1' })

function refuseNextPlanningMutation(): void {
  getStubPlanningTransport().failNext(
    new PlanningCacheError('The server refused the planning change.', undefined, 422)
  )
}

beforeEach(() => resetStoreWithCompany())

describe('updateResource keeps a resource kind fixed after creation', () => {
  it('sends no kind change, so a person with dependents stays a person', async () => {
    const c = await requireCreated(s().addClient({ name: 'Ferris', color: '#1' }))
    const p = await requireCreated(s().addProject({ name: 'P', clientId: c.id, color: '#2' }))
    const t = await requireCreated(s().addActivity({ name: 'T', kind: 'project', projectId: p.id }))
    const r = await requireCreated(s().addResource({ ...personDraft }))
    await s().addAllocation({
      resourceId: r.id,
      activityId: t.id,
      startDate: '2026-06-01',
      endDate: '2026-06-03',
      hoursPerDay: 8,
      status: 'confirmed',
    })
    const callsBefore = getStubPlanningTransport().calls.length
    const before = s().planning.revision

    await s().updateResource(r.id, { kind: 'external' })
    await s().updateResource(r.id, { kind: 'placeholder' })

    expect(getStubPlanningTransport().calls).toHaveLength(callsBefore)
    expect(s().data.resources[0]?.kind).toBe('person')
    expect(s().planning.revision).toBe(before)
  })
  it('editing an external resource’s OTHER fields (name) with no dependents still SUCCEEDS', async () => {
    const ext = await requireCreated(
      s().addResource({
        ...personDraft,
        name: 'Outsource',
        kind: 'external',
      })
    )
    await s().updateResource(ext.id, { name: 'Outsource Co' })
    expect(s().data.resources.find((r) => r.id === ext.id)?.name).toBe('Outsource Co')
  })
})

describe('parent edits cannot invalidate existing placeholder allocations', () => {
  it('rejects a placeholder project rebind atomically', async () => {
    const c = await requireCreated(s().addClient({ name: 'Ferris', color: '#1' }))
    const p1 = await requireCreated(s().addProject({ name: 'P1', clientId: c.id, color: '#2' }))
    const p2 = await requireCreated(s().addProject({ name: 'P2', clientId: c.id, color: '#3' }))
    const t = await requireCreated(
      s().addActivity({ name: 'T', kind: 'project', projectId: p1.id })
    )
    const ph = await requireCreated(
      s().addResource({
        ...personDraft,
        kind: 'placeholder',
        projectId: p1.id,
      })
    )
    await s().addAllocation({
      resourceId: ph.id,
      activityId: t.id,
      startDate: '2026-06-01',
      endDate: '2026-06-03',
      hoursPerDay: 8,
      status: 'confirmed',
    })

    const revisionBefore = s().planning.revision
    refuseNextPlanningMutation()
    await expect(s().updateResource(ph.id, { projectId: p2.id })).rejects.toMatchObject({
      status: 422,
    })
    expect(getStubPlanningTransport().calls.at(-1)).toMatchObject({
      operation: 'resource.update',
      id: ph.id,
      changes: { projectId: p2.id },
    })
    expect(s().data.resources.find((resource) => resource.id === ph.id)?.projectId).toBe(p1.id)
    expect(s().planning.revision).toBe(revisionBefore)
  })

  it('rejects an activity project change atomically', async () => {
    const c = await requireCreated(s().addClient({ name: 'Ferris', color: '#1' }))
    const p1 = await requireCreated(s().addProject({ name: 'P1', clientId: c.id, color: '#2' }))
    const p2 = await requireCreated(s().addProject({ name: 'P2', clientId: c.id, color: '#3' }))
    const t = await requireCreated(
      s().addActivity({ name: 'T', kind: 'project', projectId: p1.id })
    )
    const ph = await requireCreated(
      s().addResource({
        ...personDraft,
        kind: 'placeholder',
        projectId: p1.id,
      })
    )
    await s().addAllocation({
      resourceId: ph.id,
      activityId: t.id,
      startDate: '2026-06-01',
      endDate: '2026-06-03',
      hoursPerDay: 8,
      status: 'confirmed',
    })

    const revisionBefore = s().planning.revision
    refuseNextPlanningMutation()
    await expect(s().updateActivity(t.id, { projectId: p2.id })).rejects.toMatchObject({
      status: 422,
    })
    expect(getStubPlanningTransport().calls.at(-1)).toMatchObject({
      operation: 'catalogue.update',
      entity: { entity: 'activities', id: t.id, changes: { projectId: p2.id } },
    })
    expect(s().data.activities.find((activityRow) => activityRow.id === t.id)?.projectId).toBe(
      p1.id
    )
    expect(s().planning.revision).toBe(revisionBefore)
  })
})
