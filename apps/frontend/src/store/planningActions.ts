import type { StoreApi } from 'zustand'
import { createId } from '@capacitylens/shared/lib/id'
import {
  assertDateRange,
  assertResourceExists,
  getOwned,
} from '@capacitylens/shared/domain/mutations'
import { isWeekdaySet, normalizeCompanyWorkingDays } from '@capacitylens/shared/lib/workingWeek'
import { clampWorkingHoursPerDay, MAX_HOURS_PER_DAY } from '@capacitylens/shared/types/entities'
import type {
  Activity,
  Allocation,
  Client,
  Company,
  Discipline,
  Entity,
  ID,
  Phase,
  Project,
  ScopedEntityKey,
} from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import type { PlanningMutationSuccess } from '@/api/planningContracts'
import { canWritePlanning } from '@/data/planning/planningAccess'
import type { PlanningPhase } from '@/data/planning/planningCacheTypes'
import {
  buildAllocationCreate,
  buildAllocationDuplicate,
  buildAllocationUpdate,
  buildCatalogueCreate,
  buildCatalogueUpdate,
  buildClosureCreate,
  buildClosureUpdate,
  buildResourceCreate,
  buildResourceUpdate,
  buildSettingsUpdate,
  buildTimeOffCreate,
  buildTimeOffUpdate,
  listDeletedAllocations,
  listUpdatedAts,
} from '@/data/planning/planningIntents'
import type { PlanningIntentRequest } from '@/data/planning/planningIntents'
import type {
  AllocationCreateResult,
  AllocationSaveAdvisory,
  CreateResult,
  Draft,
  Patch,
  RepeatRange,
  StoreEntityActions,
  StoreState,
} from './types'

type CatalogueKey = 'clients' | 'projects' | 'phases' | 'activities' | 'disciplines'

const applyPatch = <T extends Entity>(row: T, patch: Patch<T>): T => {
  const next = { ...row, ...patch }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) Object.assign(next, { [key]: null })
  }
  return next
}

function assertSuppliedHours(hours: number): void {
  if (!Number.isFinite(hours) || hours < 0 || hours > MAX_HOURS_PER_DAY) {
    throw new Error(`Hours per day must be a finite number between 0 and ${MAX_HOURS_PER_DAY}.`)
  }
}

function projectPendingAllocation(existing: Allocation, phase: PlanningPhase): Allocation {
  if (phase.kind !== 'writing') return existing
  const pending = phase.queued ? [phase.write, ...phase.queued] : [phase.write]
  let current = existing
  for (const write of pending) {
    const { intent } = write.execution
    if (intent.operation === 'allocation.update' && intent.id === existing.id) {
      current = { ...current, ...intent.changes } as Allocation
    } else if (intent.operation === 'allocation.reassign' && intent.id === existing.id) {
      current = {
        ...current,
        resourceId: intent.resourceId,
        startDate: intent.startDate,
        endDate: intent.endDate,
      }
    }
  }
  return current
}

function readSaveAdvisory(receipt: PlanningMutationSuccess | undefined): AllocationSaveAdvisory {
  return {
    ...(receipt?.advisory ? { advisory: receipt.advisory } : {}),
    ...(receipt?.repeatAdvisory ? { repeatAdvisory: receipt.repeatAdvisory } : {}),
  }
}

function withExpectedUpdatedAt(
  intentRequest: PlanningIntentRequest | null,
  expectedUpdatedAt: string | undefined
): PlanningIntentRequest | null {
  return intentRequest && expectedUpdatedAt !== undefined
    ? { ...intentRequest, expectedUpdatedAt }
    : intentRequest
}

/** Checks write access against masquerade and the last accepted planning read, publishing a notice when blocked. */
export function isPlanningWriteBlocked(state: StoreState): boolean {
  if (state.masquerade.kind !== 'inactive') {
    state.setNotice(m.notice_masquerade_read_only(), 'error')
    return true
  }
  if (canWritePlanning(state.planning.access)) return false
  const message =
    state.planning.access !== null
      ? m.notice_viewer_read_only()
      : state.planning.phase.kind === 'failed'
        ? m.access_unavailable_summary()
        : m.access_checking_summary()
  state.setNotice(message, 'error')
  return true
}

/** Creates all typed entity and settings write actions backed by the planning session. */
export function createPlanningActions(
  get: StoreApi<StoreState>['getState']
): StoreEntityActions & Pick<StoreState, 'updateCompany'> {
  const blocked = () => isPlanningWriteBlocked(get())

  const requireCompany = (): ID => {
    const state = get()
    const id = state.activeCompanyId
    if (!id) throw new Error('No active company is selected.')
    if (
      !state.data.companies.some((company) => company.id === id) &&
      !state.companySummaries.some((company) => company.id === id)
    ) {
      throw new Error('The active company is not loaded — cannot mutate scoped data.')
    }
    return id
  }

  const requireCreateCompany = (): ID => {
    const companyId = requireCompany()
    const { data, planning, masquerade } = get()
    if (
      masquerade.kind === 'inactive' &&
      planning.access === null &&
      planning.phase.kind === 'failed' &&
      !data.companies.some((row) => row.id === companyId)
    ) {
      throw new Error('No active company is selected.')
    }
    return companyId
  }

  const unpreparedError = (companyId: string, fallback: string) =>
    new Error(
      get().data.companies.some((row) => row.id === companyId)
        ? fallback
        : 'No active company is selected.'
    )

  const owned = <K extends ScopedEntityKey>(key: K, id: ID, companyId = requireCompany()) =>
    getOwned({ data: get().data, companyId, key, id })

  const send = (intentRequest: PlanningIntentRequest | null) =>
    intentRequest ? get().sendPlanningIntent(intentRequest) : Promise.resolve(undefined)

  const requireRow = <K extends ScopedEntityKey>(
    key: K,
    id: ID,
    missingMessage = 'The saved planning row was not returned.'
  ): StoreState['data'][K][number] => {
    const row = get().data[key].find((candidate) => candidate.id === id)
    if (!row) throw new Error(missingMessage)
    return row
  }

  const createCatalogue = async <T extends Client | Project | Phase | Activity | Discipline>(
    key: CatalogueKey,
    fields: Omit<Draft<T>, 'sortOrder'>
  ): Promise<CreateResult<T>> => {
    const companyId = requireCreateCompany()
    if (blocked()) return { kind: 'blocked' }
    const id = createId()
    const intentRequest = buildCatalogueCreate({
      data: get().data,
      companyId,
      args: { entity: key, id, fields } as Parameters<typeof buildCatalogueCreate>[0]['args'],
    })
    if (!intentRequest) {
      throw unpreparedError(companyId, 'The planning change could not be prepared.')
    }
    await send(intentRequest)
    return { kind: 'created', value: requireRow(key, id) as T }
  }

  const updateCatalogue = async (
    key: CatalogueKey,
    id: string,
    changes: object,
    expectedUpdatedAt?: string
  ) => {
    const companyId = requireCompany()
    if (blocked()) return
    const original = owned(key, id, companyId)
    if (!original) return
    await send(
      withExpectedUpdatedAt(
        buildCatalogueUpdate({
          data: get().data,
          companyId,
          original,
          args: { entity: key, id, changes },
        }),
        expectedUpdatedAt
      )
    )
  }

  const deleteCatalogue = async (
    key: 'phases' | 'disciplines',
    id: string,
    expectedUpdatedAt?: string
  ) => {
    const companyId = requireCompany()
    if (blocked()) return
    const original = owned(key, id, companyId)
    if (!original) return
    await send({
      intent: { operation: 'catalogue.delete', entity: { entity: key, id } },
      expectedUpdatedAt: expectedUpdatedAt ?? original.updatedAt,
    })
  }

  const prepareAllocationDraft = (input: Draft<Allocation>) => {
    const companyId = requireCompany()
    if (blocked()) return null
    assertSuppliedHours(input.hoursPerDay)
    assertDateRange(input.startDate, input.endDate)
    return { companyId, data: get().data, id: createId(), fields: input }
  }

  return {
    addDiscipline: (input) => createCatalogue<Discipline>('disciplines', input),
    updateDiscipline: (id, patch, expectedUpdatedAt) =>
      updateCatalogue('disciplines', id, patch, expectedUpdatedAt),
    deleteDiscipline: (id, expectedUpdatedAt) =>
      deleteCatalogue('disciplines', id, expectedUpdatedAt),

    addClient: (input) => createCatalogue<Client>('clients', input),
    updateClient: (id, patch, expectedUpdatedAt) =>
      updateCatalogue('clients', id, patch, expectedUpdatedAt),

    addProject: (input) => createCatalogue<Project>('projects', input),
    updateProject: (id, patch, expectedUpdatedAt) =>
      updateCatalogue('projects', id, patch, expectedUpdatedAt),

    addPhase: (input) => createCatalogue<Phase>('phases', input),
    updatePhase: (id, patch, expectedUpdatedAt) =>
      updateCatalogue('phases', id, patch, expectedUpdatedAt),
    deletePhase: (id, expectedUpdatedAt) => deleteCatalogue('phases', id, expectedUpdatedAt),

    addActivity: (input) => createCatalogue<Activity>('activities', input),
    updateActivity: (id, patch, expectedUpdatedAt) =>
      updateCatalogue('activities', id, patch, expectedUpdatedAt),
    deleteActivity: async (id, expectedUpdatedAt) => {
      const companyId = requireCompany()
      if (blocked()) return undefined
      const original = owned('activities', id, companyId)
      if (!original) return undefined
      return send({
        intent: { operation: 'catalogue.archive', entity: { entity: 'activities', id } },
        expectedUpdatedAt: expectedUpdatedAt ?? original.updatedAt,
      })
    },

    addResource: async (input) => {
      const companyId = requireCreateCompany()
      if (blocked()) return { kind: 'blocked' }
      const id = createId()
      const fields = {
        ...input,
        workingHoursPerDay: clampWorkingHoursPerDay(input.workingHoursPerDay),
      }
      const intentRequest = buildResourceCreate({
        data: get().data,
        companyId,
        args: { id, fields },
      })
      if (!intentRequest) throw unpreparedError(companyId, 'The resource could not be prepared.')
      await send(intentRequest)
      return { kind: 'created', value: requireRow('resources', id) }
    },

    updateResource: async (id, patch, expectedUpdatedAt) => {
      const companyId = requireCompany()
      if (blocked()) return
      const original = owned('resources', id, companyId)
      if (!original) return
      const changes =
        patch.workingHoursPerDay === undefined
          ? patch
          : { ...patch, workingHoursPerDay: clampWorkingHoursPerDay(patch.workingHoursPerDay) }
      await send(
        withExpectedUpdatedAt(
          buildResourceUpdate({ data: get().data, companyId, original, args: { id, changes } }),
          expectedUpdatedAt
        )
      )
    },

    addAllocation: async (input): Promise<AllocationCreateResult<Allocation>> => {
      const draft = prepareAllocationDraft(input)
      if (!draft) return { kind: 'blocked' }
      const intentRequest = buildAllocationCreate({
        data: draft.data,
        companyId: draft.companyId,
        args: { id: draft.id, fields: draft.fields },
      })
      if (!intentRequest) throw new Error('The allocation could not be prepared for saving.')
      const receipt = await send(intentRequest)
      return {
        kind: 'created',
        value: requireRow('allocations', draft.id, 'Allocation creation produced no row.'),
        ...readSaveAdvisory(receipt),
      }
    },

    addRepeatedAllocation: async (
      input,
      repeat: RepeatRange
    ): Promise<AllocationCreateResult<Allocation[]>> => {
      const draft = prepareAllocationDraft(input)
      if (!draft) return { kind: 'blocked' }
      const intentRequest = buildAllocationCreate({
        data: draft.data,
        companyId: draft.companyId,
        args: { id: draft.id, fields: draft.fields },
      })
      if (!intentRequest || intentRequest.intent.operation !== 'allocation.create') {
        throw new Error('The allocation could not be prepared for saving.')
      }
      const receipt = await send({
        intent: {
          operation: 'allocation.createGroup',
          allocation: intentRequest.intent.allocation,
          repeat,
        },
      })
      const laterIds = (receipt?.changes.upserts ?? [])
        .flatMap((change) => (change.entity === 'allocations' ? [change.row] : []))
        .filter((row) => row.id !== draft.id)
        .sort((left, right) => left.startDate.localeCompare(right.startDate))
        .map((row) => row.id)
      return {
        kind: 'created',
        value: [draft.id, ...laterIds].map((id) =>
          requireRow('allocations', id, 'Allocation creation produced no row.')
        ),
        ...readSaveAdvisory(receipt),
      }
    },

    duplicateAllocation: async (sourceId, input): Promise<AllocationCreateResult<Allocation>> => {
      const draft = prepareAllocationDraft(input)
      if (!draft) return { kind: 'blocked' }
      const original = owned('allocations', sourceId, draft.companyId)
      if (!original) throw new Error('The allocation to duplicate no longer exists.')
      const intentRequest = buildAllocationDuplicate({
        data: draft.data,
        companyId: draft.companyId,
        original,
        args: { sourceId, id: draft.id, fields: draft.fields },
      })
      if (!intentRequest) throw new Error('The allocation could not be prepared for saving.')
      const receipt = await send(intentRequest)
      return {
        kind: 'created',
        value: requireRow('allocations', draft.id, 'Allocation creation produced no row.'),
        ...readSaveAdvisory(receipt),
      }
    },

    updateAllocation: async (id, patch, expectedUpdatedAt) => {
      const state = get()
      const existing = owned('allocations', id)
      if (!existing || blocked()) return false
      const projected = projectPendingAllocation(existing, state.planning.phase)
      const effective = applyPatch(projected, patch)
      assertSuppliedHours(effective.hoursPerDay)
      assertDateRange(effective.startDate, effective.endDate)
      const intentRequest = buildAllocationUpdate({
        data: state.data,
        companyId: existing.companyId,
        original: projected,
        args: { id, changes: patch },
      })
      if (!intentRequest) return false
      return readSaveAdvisory(
        await send({
          ...intentRequest,
          expectedUpdatedAt: expectedUpdatedAt ?? existing.updatedAt,
        })
      )
    },

    reassignAllocation: async (id, placement, expectedUpdatedAt) => {
      const existing = owned('allocations', id)
      if (!existing || blocked()) return false
      assertDateRange(placement.startDate, placement.endDate)
      return readSaveAdvisory(
        await send({
          intent: { operation: 'allocation.reassign', id, ...placement },
          expectedUpdatedAt: expectedUpdatedAt ?? existing.updatedAt,
        })
      )
    },

    deleteAllocation: async (id, expectedUpdatedAt) => {
      if (blocked()) return
      const existing = owned('allocations', id)
      if (!existing) return
      await send({
        intent: { operation: 'allocation.delete', id },
        expectedUpdatedAt: expectedUpdatedAt ?? existing.updatedAt,
      })
    },

    deleteAllocationSeriesFrom: async (id, expectedUpdatedAt) => {
      if (blocked()) return
      const target = owned('allocations', id)
      if (!target) return
      if (!target.seriesId) throw new Error('This allocation is not part of a repeat series.')
      const deleted = listDeletedAllocations(get().data.allocations, id, true)
      await send({
        intent: {
          operation: 'allocation.delete',
          id,
          scope: 'future',
          expectedUpdatedAts: {
            ...listUpdatedAts(deleted),
            [id]: expectedUpdatedAt ?? target.updatedAt,
          },
        },
      })
    },

    addTimeOff: async (input) => {
      const companyId = requireCreateCompany()
      if (blocked()) return { kind: 'blocked' }
      assertResourceExists({ data: get().data, companyId, resourceId: input.resourceId })
      const id = createId()
      const intentRequest = buildTimeOffCreate({
        data: get().data,
        companyId,
        args: { id, fields: input },
      })
      if (!intentRequest) {
        throw unpreparedError(companyId, 'The time-off entry could not be prepared.')
      }
      await send(intentRequest)
      return { kind: 'created', value: requireRow('timeOff', id) }
    },

    addRepeatedTimeOff: async (input, repeat) => {
      const companyId = requireCreateCompany()
      if (blocked()) return { kind: 'blocked' }
      assertResourceExists({ data: get().data, companyId, resourceId: input.resourceId })
      const firstId = createId()
      const intentRequest = buildTimeOffCreate({
        data: get().data,
        companyId,
        args: { id: firstId, fields: input },
      })
      if (!intentRequest || intentRequest.intent.operation !== 'timeOff.create') {
        throw unpreparedError(companyId, 'The time-off entry could not be prepared.')
      }
      const receipt = await send({
        intent: { operation: 'timeOff.repeat', timeOff: intentRequest.intent.timeOff, repeat },
      })
      const laterIds = (receipt?.changes.upserts ?? [])
        .flatMap((change) => (change.entity === 'timeOff' ? [change.row] : []))
        .filter((row) => row.id !== firstId)
        .sort((left, right) => left.startDate.localeCompare(right.startDate))
        .map((row) => row.id)
      return {
        kind: 'created',
        value: [firstId, ...laterIds].map((id) => requireRow('timeOff', id)),
      }
    },

    updateTimeOff: async (id, changes, expectedUpdatedAt) => {
      const companyId = requireCompany()
      if (blocked()) return
      const original = owned('timeOff', id, companyId)
      if (!original) return
      await send(
        withExpectedUpdatedAt(
          buildTimeOffUpdate({ data: get().data, companyId, original, args: { id, changes } }),
          expectedUpdatedAt
        )
      )
    },

    deleteTimeOff: async (id, expectedUpdatedAt) => {
      const companyId = requireCompany()
      if (blocked()) return
      const original = owned('timeOff', id, companyId)
      if (!original) return
      await send({
        intent: { operation: 'timeOff.delete', id },
        expectedUpdatedAt: expectedUpdatedAt ?? original.updatedAt,
      })
    },

    addClosure: async (input) => {
      const companyId = requireCreateCompany()
      if (blocked()) return { kind: 'blocked' }
      const id = createId()
      const intentRequest = buildClosureCreate({
        data: get().data,
        companyId,
        args: { id, fields: input },
      })
      if (!intentRequest) throw unpreparedError(companyId, 'The closure could not be prepared.')
      await send(intentRequest)
      return { kind: 'created', value: requireRow('closures', id) }
    },

    updateClosure: async (id, changes, expectedUpdatedAt) => {
      const companyId = requireCompany()
      if (blocked()) return
      const original = owned('closures', id, companyId)
      if (!original) return
      await send(
        withExpectedUpdatedAt(
          buildClosureUpdate({ data: get().data, companyId, original, args: { id, changes } }),
          expectedUpdatedAt
        )
      )
    },

    deleteClosure: async (id, expectedUpdatedAt) => {
      const companyId = requireCompany()
      if (blocked()) return
      const original = owned('closures', id, companyId)
      if (!original) return
      await send({
        intent: { operation: 'closure.delete', id },
        expectedUpdatedAt: expectedUpdatedAt ?? original.updatedAt,
      })
    },

    updateCompany: async (id: string, patch: Patch<Company>, expectedUpdatedAt?: string) => {
      const companyId = requireCompany()
      if (blocked()) return
      if (id !== companyId) {
        throw new Error('Cannot update a company other than the active company.')
      }
      const original = get().data.companies.find((row) => row.id === id)
      if (!original) return
      if (
        patch.workingDays != null &&
        (!isWeekdaySet(patch.workingDays) || patch.workingDays.length === 0)
      ) {
        throw new Error(
          'At least one working day is required, using unique whole-number weekdays from 0 to 6.'
        )
      }
      const changes =
        patch.workingDays == null
          ? patch
          : {
              ...patch,
              workingDays: normalizeCompanyWorkingDays(
                patch.workingDays,
                original.weekStartsOn ?? 1
              ),
            }
      await send(
        withExpectedUpdatedAt(
          buildSettingsUpdate({ data: get().data, companyId: id, original, args: changes }),
          expectedUpdatedAt
        )
      )
    },
  }
}
