import { queuePlanningPatch } from '@/test/planning/queuePlanningPatch'
import { requireCreated } from '@/test/requireCreated'
import { describe, it, expect, beforeEach, onTestFinished, vi } from 'vitest'
import { hasActiveFilters, useStore } from './useStore'
import {
  resetStoreWithCompany,
  resetStoreWithData,
  makeAppData,
  makeCompany,
  makeResourceDraft,
  updatePlanningFixtureSource,
} from '@/test/fixtures'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'
import { addDaysISO, getWeekday } from '@capacitylens/shared/lib/dateMath'
import { formatDayMonth } from '@/lib/dateDisplay'
import { resolveDateStyle } from './selectors'
import { PAST_BUFFER_DAYS } from '@/lib/schedulerConfig'

const s = () => useStore.getState()
beforeEach(() => resetStoreWithCompany())

const personDraft = makeResourceDraft({ name: 'Ty', jobTitle: 'Dev', color: '#1' })

describe('store CRUD', () => {
  it('adds entities with a generated id and timestamps', async () => {
    const r = await requireCreated(s().addResource({ ...personDraft }))
    expect(r.id).toBeTruthy()
    expect(r.createdAt).toBeTruthy()
    expect(r.updatedAt).toBeTruthy()
    expect(s().data.resources).toHaveLength(1)
  })

  it('applies the row timestamp returned by the read after an update', async () => {
    const client = await requireCreated(s().addClient({ name: 'Boundary', color: '#111111' }))
    const serverRow = { ...client, name: 'Last successor', updatedAt: '2098-01-01T00:00:00.001Z' }
    queuePlanningPatch(() => ({ upserts: [{ entity: 'clients', row: serverRow }], removed: [] }))
    await s().updateClient(client.id, { name: serverRow.name })
    expect(s().data.clients.find((row) => row.id === client.id)).toMatchObject(serverRow)
  })
  it('updates fields from the planning receipt', async () => {
    const r = await requireCreated(s().addResource({ ...personDraft }))
    await s().updateResource(r.id, { name: 'Tyler' })
    const updated = s().data.resources[0]
    if (!updated) throw new Error('Expected updated resource')
    expect(updated.name).toBe('Tyler')
    expect(updated.id).toBe(r.id)
  })
})

describe('store scheduler UI', () => {
  it('setZoom sets the weeks-visible level', () => {
    s().setZoom(8)
    expect(s().ui.zoom).toBe(8)
    s().setZoom(1)
    expect(s().ui.zoom).toBe(1)
  })

  it('panDays shifts the origin', () => {
    s().setOriginDate('2026-06-01')
    s().panDays(7)
    expect(s().ui.originDate).toBe('2026-06-08')
  })
  it('setActiveCompany reopens on the current week (resets a panned origin/focus)', () => {
    s().setOriginDate('2020-01-01')

    s().setActiveCompany(s().activeCompanyId)
    expect(s().ui.originDate).not.toBe('2020-01-01')
    expect(getWeekday(s().ui.focusDate)).toBe(1)

    expect(s().ui.originDate).toBe(addDaysISO(s().ui.focusDate, -PAST_BUFFER_DAYS))
  })
  it('preserves the visible week when refreshing the currently loaded company', async () => {
    s().goToDate('2026-09-09')
    // Moving the grid reads the capacity for its new window; let that read land first.
    await s().refreshPlanning()
    const before = {
      originDate: s().ui.originDate,
      focusDate: s().ui.focusDate,
    }

    updatePlanningFixtureSource(
      makeAppData({ companies: [makeCompany({ name: 'Updated company name' })] })
    )
    await s().refreshPlanning()

    expect(s().data.companies[0]?.name).toBe('Updated company name')
    expect({
      originDate: s().ui.originDate,
      focusDate: s().ui.focusDate,
    }).toEqual(before)
  })

  it.each([0, 1] as const)(
    're-anchors the first canonical snapshot to the selected company week start (%s)',
    async (weekStartsOn) => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-06-03T12:00:00Z'))
      onTestFinished(() => {
        vi.useRealTimers()
      })
      const companyId = 'late-company'
      s().setCompanySummaries({ list: [{ id: companyId, name: 'Late company', role: 'owner' }] })
      updatePlanningFixtureSource(
        makeAppData({
          companies: [makeCompany({ id: companyId, weekStartsOn })],
        })
      )
      s().setActiveCompany(companyId)
      s().goToDate('2031-09-10')
      await s().refreshPlanning()

      expect(getWeekday(s().ui.focusDate)).toBe(weekStartsOn)
      // The clock is pinned to 2026-06-03, so the panned 2031 week can never be today's week.
      expect(s().ui.focusDate).not.toBe('2031-09-07')
      expect(s().ui.originDate).toBe(addDaysISO(s().ui.focusDate, -PAST_BUFFER_DAYS))
    }
  )

  it('uses the optional first-read focus once without changing today or later navigation', async () => {
    const companyId = 'weekend-demo-company'
    s().setCompanySummaries({ list: [{ id: companyId, name: 'Weekend demo', role: 'owner' }] })
    updatePlanningFixtureSource(makeAppData({ companies: [makeCompany({ id: companyId })] }))
    getStubPlanningTransport().setToday('2027-01-03')
    getStubPlanningTransport().setInitialScheduleDate('2027-01-04')
    s().setActiveCompany(companyId)
    s().goToDate('2031-09-10')
    await s().refreshPlanning()

    expect(s().ui.focusDate).toBe('2027-01-04')
    expect(s().planning.today).toBe('2027-01-03')
    expect(s().planning.initialScheduleDate).toBeNull()

    s().goToDate('2031-09-10')
    await s().refreshPlanning({ fresh: true })
    expect(s().ui.focusDate).toBe('2031-09-08')
    s().goToToday()
    expect(s().ui.focusDate).toBe('2026-12-28')
  })

  it('the date format is company data and followed by the formatters', async () => {
    const companyId = s().activeCompanyId
    if (!companyId) throw new Error('Expected an active company.')
    await s().updateCompany(companyId, { dateStyle: 'month-day' })
    expect(resolveDateStyle(s().data, companyId)).toBe('month-day')

    expect(formatDayMonth('2026-09-09', resolveDateStyle(s().data, companyId))).toBe('Sep 9')
  })

  it('setDrawMode toggles between work and time off', () => {
    s().setDrawMode('timeOff')
    expect(s().ui.drawMode).toBe('timeOff')
    s().setDrawMode('work')
    expect(s().ui.drawMode).toBe('work')
  })

  it('toggleGroup collapses and expands a discipline', () => {
    s().toggleGroup('d-design')
    expect(s().ui.collapsedGroups).toContain('d-design')
    s().toggleGroup('d-design')
    expect(s().ui.collapsedGroups).not.toContain('d-design')
  })
  it('consumeResourceJump clears only a jump to that resource', () => {
    s().jumpToResource('r1')
    s().consumeResourceJump('r2')
    expect(s().ui.scrollToResource).toBe('r1')
    s().consumeResourceJump('r1')
    expect(s().ui.scrollToResource).toBeNull()
  })
  it('setFilters merges, hasActiveFilters reflects state, clearFilters resets', () => {
    s().clearFilters()
    expect(hasActiveFilters(s().ui.filters)).toBe(false)
    s().setFilters({ search: 'ty', hideTentative: true })
    expect(s().ui.filters.search).toBe('ty')
    expect(s().ui.filters.hideTentative).toBe(true)
    expect(hasActiveFilters(s().ui.filters)).toBe(true)
    s().clearFilters()
    expect(s().ui.filters.search).toBe('')
    expect(hasActiveFilters(s().ui.filters)).toBe(false)
  })

  it('setFilters keeps the specific-activity and activity-kind lenses mutually exclusive', () => {
    s().clearFilters()
    s().setFilters({ activityKind: 'internal' })
    s().setFilters({ activityId: 'activity-1' })
    expect(s().ui.filters.activityId).toBe('activity-1')
    expect(s().ui.filters.activityKind).toBeNull()

    s().setFilters({ activityKind: 'allProjects' })
    expect(s().ui.filters.activityKind).toBe('allProjects')
    expect(s().ui.filters.activityId).toBeNull()
  })

  it('gives activity kind precedence when one patch supplies both activity lenses', () => {
    s().clearFilters()
    s().setFilters({ activityId: 'activity-1', activityKind: 'internal' })

    expect(s().ui.filters.activityKind).toBe('internal')
    expect(s().ui.filters.activityId).toBeNull()
  })
  it('clears a stale project when the client filter changes', async () => {
    const queen = await requireCreated(s().addClient({ name: 'Queen Consolidated', color: '#111' }))
    const lex = await requireCreated(s().addClient({ name: 'LexCorp', color: '#222' }))
    const project = await requireCreated(
      s().addProject({ name: 'Project Watchtower', clientId: queen.id, color: '#333' })
    )
    s().setFilters({ clientId: queen.id, projectId: project.id })
    s().setFilters({ clientId: lex.id })
    expect(s().ui.filters).toMatchObject({ clientId: lex.id, projectId: null })
  })

  it('keeps a project when the client filter changes to its client', async () => {
    const queen = await requireCreated(s().addClient({ name: 'Queen Consolidated', color: '#111' }))
    const project = await requireCreated(
      s().addProject({ name: 'Project Watchtower', clientId: queen.id, color: '#333' })
    )
    s().setFilters({ projectId: project.id })
    s().setFilters({ clientId: queen.id })
    expect(s().ui.filters).toMatchObject({ clientId: queen.id, projectId: project.id })
  })

  it('clears a stale project when the client filter is cleared', () => {
    s().setFilters({ clientId: 'client-1', projectId: 'project-1' })
    s().setFilters({ clientId: null })
    expect(s().ui.filters).toMatchObject({ lens: 'none', clientId: null, projectId: null })
  })

  it('gives the activity lens precedence when one patch spans both lens families', () => {
    s().clearFilters()
    s().setFilters({ activityId: 'activity-1', clientId: 'client-1' })

    expect(s().ui.filters.activityId).toBe('activity-1')
    expect(s().ui.filters.clientId).toBeNull()
    expect(s().ui.filters.projectId).toBeNull()
  })
  it('goToToday resets the origin and bumps recenterToken (so the grid re-scrolls)', () => {
    const before = s().ui.recenterToken
    s().setOriginDate('2020-01-01')
    s().goToToday()
    expect(s().ui.recenterToken).toBe(before + 1)
    expect(s().ui.originDate).not.toBe('2020-01-01')

    expect(getWeekday(s().ui.focusDate)).toBe(1)
    expect(s().ui.originDate).toBe(addDaysISO(s().ui.focusDate, -PAST_BUFFER_DAYS))
  })

  it('setNotice sets and clears the transient message', () => {
    s().setNotice('Nope')
    expect(s().notice?.message).toBe('Nope')
    s().setNotice(null)
    expect(s().notice).toBeNull()
  })

  it('setNotice records severity (info default, error opt-in) so the UI can persist errors', () => {
    s().setNotice('Heads up')
    expect(s().notice?.tone).toBe('info')
    s().setNotice('Boom', 'error')
    expect(s().notice?.tone).toBe('error')

    s().setNotice(null)
    expect(s().notice).toBeNull()
  })

  it('goToDate snaps focusDate to the week start and bumps recenterToken', () => {
    const before = s().ui.recenterToken

    s().goToDate('2026-09-09')
    expect(getWeekday(s().ui.focusDate)).toBe(1)
    expect(s().ui.focusDate).toBe('2026-09-07')
    expect(s().ui.recenterToken).toBe(before + 1)

    expect(s().ui.originDate).toBe(addDaysISO('2026-09-07', -PAST_BUFFER_DAYS))
  })

  it('goToDate snaps to the company week start when weekStartsOn=0 (Sunday) — not a hardcoded Monday', async () => {
    const sunStart = 'acct-sun'
    await resetStoreWithData(
      makeAppData({
        companies: [makeCompany({ id: sunStart, weekStartsOn: 0 })],
      }),
      sunStart
    )

    useStore.getState().goToDate('2026-09-09')
    expect(useStore.getState().ui.focusDate).toBe('2026-09-06')
    expect(getWeekday(useStore.getState().ui.focusDate)).toBe(0)

    expect(useStore.getState().ui.originDate).toBe(addDaysISO('2026-09-06', -PAST_BUFFER_DAYS))
  })
})
