import { describe, expect, it } from 'vitest'
import { createTestPlanningTransport } from '@/test/createTestPlanningTransport'
import { createCompanySlice } from './companySlice'
import { createPlanningSessionSlice } from './planningSessionSlice'
import { createRuntimeSlice } from './runtimeSlice'
import { createSchedulerSlice } from './schedulerSlice'
import { createPlanningActions, isPlanningWriteBlocked } from '@/store/planningActions'
import { buildEmptyFilters, useStore } from '@/store/useStore'

describe('store slice composition', () => {
  it('owns every store key exactly once', () => {
    const set = useStore.setState
    const get = useStore.getState
    const slices = [
      createCompanySlice()(set, get, useStore),
      createRuntimeSlice(set, get, useStore),
      createSchedulerSlice(buildEmptyFilters)(set, get, useStore),
      createPlanningSessionSlice(
        () => isPlanningWriteBlocked(get()),
        createTestPlanningTransport()
      )(set, get, useStore),
      createPlanningActions(get),
    ]

    const keySets = slices.map((slice) => new Set(Object.keys(slice)))
    for (const [left, leftKeys] of keySets.entries()) {
      for (const rightKeys of keySets.slice(left + 1)) {
        expect([...leftKeys].filter((key) => rightKeys.has(key))).toEqual([])
      }
    }

    const composedKeys = [...new Set(slices.flatMap((slice) => Object.keys(slice)))].sort()
    expect(composedKeys).toEqual(Object.keys(useStore.getState()).sort())
  })

  it('keeps every StoreState action in the composed store', () => {
    const actionNames = Object.entries(useStore.getState())
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name)

    expect(actionNames).toEqual(
      expect.arrayContaining([
        'updateCompany',
        'setActiveCompany',
        'setCompanySummaries',
        'setHydrated',
        'setNotice',
        'announceCapacity',
        'setDirtyFormSource',
        'setDraggingAllocation',
        'setTheme',
        'setUtilisationPref',
        'setBarLabelPref',
        'setSidebarOpen',
        'setMinimiseWeekends',
        'invalidateMemberships',
        'setMasquerade',
        'addDiscipline',
        'updateDiscipline',
        'deleteDiscipline',
        'addResource',
        'updateResource',
        'addClient',
        'updateClient',
        'addProject',
        'updateProject',
        'addPhase',
        'updatePhase',
        'deletePhase',
        'addActivity',
        'updateActivity',
        'deleteActivity',
        'addAllocation',
        'addRepeatedAllocation',
        'updateAllocation',
        'reassignAllocation',
        'deleteAllocation',
        'deleteAllocationSeriesFrom',
        'addTimeOff',
        'addRepeatedTimeOff',
        'updateTimeOff',
        'deleteTimeOff',
        'addClosure',
        'updateClosure',
        'deleteClosure',
        'setZoom',
        'setOriginDate',
        'panDays',
        'goToToday',
        'goToDate',
        'setDrawMode',
        'selectAllocation',
        'setFilters',
        'clearFilters',
        'toggleGroup',
        'jumpToResource',
        'consumeResourceJump',
      ])
    )
  })
})
