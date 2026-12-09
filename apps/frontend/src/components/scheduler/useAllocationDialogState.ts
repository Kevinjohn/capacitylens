import { useFormLifetimeClose } from '@/hooks/useFormLifetimeClose'
import { m } from '@/i18n'
import { normalizeCompanyWorkingDays } from '@capacitylens/shared/lib/workingWeek'
import { parseDate } from '@capacitylens/shared/lib/dateMath'
import { hasHourlyLoad } from '@capacitylens/shared/types/entities'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import { resolveDefaultRepeatUntilDate } from '@capacitylens/shared/lib/repeatingDates'
import type { AllocationStatus, ISODate, Resource } from '@capacitylens/shared/types/entities'
import { useCanEdit } from '@/auth/permissionContext'
import { isSoleAcknowledgedAdvance } from '@/data/planning/planningReadiness'
import { useCompanyToday } from '@/hooks/useCompanyToday'
import { useFieldError, useFieldErrorFocus } from '@/hooks/useFieldError'
import { formatWeekdayScheduleDate } from '@/lib/dateDisplay'
import { resolveResourceDisplayName } from '@/lib/metadata'
import {
  hasExternalResourcesEnabled,
  canCreateInlineActivity,
  hasVisibleTaskFieldInSchedule,
  hasPlaceholdersEnabled,
  resolveSchedulingMode,
} from '@/store/selectors'
import { useActiveScopedData } from '@/store/useScopedData'
import { useStore } from '@/store/useStore'
import { useDateStyle } from '@/store/useDateStyle'
import { buildAllocationDialogSeed } from './buildAllocationDialogSeed'
import { useRepeatUntil } from '@/hooks/useRepeatUntil'
import { parseText } from '@/lib/validation'
import type { RepeatSelection } from '@/lib/repeatingAllocations'
import { buildActivityOptions } from './activityOptions'
import {
  allocationFormReducer,
  deriveAllocationDraft,
  initAllocationForm,
} from './allocationDialogDraft'
import type {
  AllocationDialogProps,
  AllocationFormAction,
  AllocationFormState,
} from './allocationDialogDraft'
import {
  addInlineOption,
  buildActivityScope,
  buildProjectOptions,
  buildResourceOptions,
} from './allocationDialogSelection'
import { buildRepeatExpansion } from './buildRepeatExpansion'
import { createAllocationIntents } from './allocationSubmit'

function useAllocationStoreActions() {
  return {
    addAllocation: useStore((state) => state.addAllocation),
    addRepeatedAllocation: useStore((state) => state.addRepeatedAllocation),
    duplicateAllocation: useStore((state) => state.duplicateAllocation),
    updateAllocation: useStore((state) => state.updateAllocation),
    deleteAllocation: useStore((state) => state.deleteAllocation),
    deleteAllocationSeriesFrom: useStore((state) => state.deleteAllocationSeriesFrom),
    addActivity: useStore((state) => state.addActivity),
    setNotice: useStore((state) => state.setNotice),
  }
}

function useSchedulingContext() {
  const mode = useStore((state) => resolveSchedulingMode(state.data, state.activeCompanyId))
  const dateStyle = useDateStyle()
  const activeCompany = useStore((state) =>
    state.data.companies.find((company) => company.id === state.activeCompanyId)
  )
  const companyWorkingDays = useMemo(
    () => normalizeCompanyWorkingDays(activeCompany?.workingDays, activeCompany?.weekStartsOn ?? 1),
    [activeCompany]
  )
  return { mode, dateStyle, companyWorkingDays }
}

function useAllocationDialogInputs(props: AllocationDialogProps) {
  const onClose = useFormLifetimeClose(props.onClose)
  const canEdit = useCanEdit()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmPastEndDate, setConfirmPastEndDate] = useState<'save' | 'duplicate' | null>(null)
  const writing = useRef(false)
  const [pending, setPending] = useState(false)
  const draftBasis = useRef({
    context: useStore.getState().planning.context,
    revision: useStore.getState().planning.revision,
  })
  const isCurrentDraft = () => {
    const planning = useStore.getState().planning
    return (
      planning.context === draftBasis.current.context &&
      planning.revision === draftBasis.current.revision
    )
  }
  const data = useActiveScopedData()
  const actions = useAllocationStoreActions()
  const addActivity: typeof actions.addActivity = async (draft) => {
    const basis = draftBasis.current
    const canAdvance = isCurrentDraft()
    const result = await actions.addActivity(draft)
    const after = useStore.getState().planning
    // Only this editor's sole acknowledged addition may advance its draft. A later read or
    // another mutation must leave the original revision stale, even if creation succeeded.
    if (canAdvance && result.kind === 'created' && isSoleAcknowledgedAdvance(basis, after)) {
      draftBasis.current = { context: after.context, revision: after.revision }
    }
    return result
  }
  const { mode, dateStyle, companyWorkingDays } = useSchedulingContext()
  // Read the active company row directly because the scoped entity projection omits companies.
  const placeholdersEnabled = useStore((state) =>
    hasPlaceholdersEnabled(state.data, state.activeCompanyId)
  )
  const externalEnabled = useStore((state) =>
    hasExternalResourcesEnabled(state.data, state.activeCompanyId)
  )
  const inlineActivityCreateEnabled = useStore((state) =>
    canCreateInlineActivity(state.data, state.activeCompanyId)
  )
  const showTaskFieldInSchedule = useStore((state) =>
    hasVisibleTaskFieldInSchedule(state.data, state.activeCompanyId)
  )
  const today = useCompanyToday()
  const isDays = mode === 'days'
  const isBlocks = !hasHourlyLoad(mode)

  const editId = props.kind === 'edit' ? props.allocationId : undefined
  const create = props.kind === 'create' ? props.create : undefined
  const editing = editId
    ? data.allocations.find((allocation) => allocation.id === editId)
    : undefined

  const resourcesById = useMemo(
    () => new Map(data.resources.map((resource) => [resource.id, resource])),
    [data.resources]
  )
  const seed = buildAllocationDialogSeed({
    editing,
    create,
    data,
    mode,
    resourceById: resourcesById,
    companyWorkingDays,
    today,
  })
  const fieldError = useFieldError()
  // Register focus before useAllocationForm registers useRepeatUntil's adjustment effect.
  useFieldErrorFocus(fieldError)

  // If the edited allocation is removed out from under us (e.g. undo), close
  // rather than silently turning into a "create" that would resurrect it.
  useEffect(() => {
    if (editId && !editing) onClose()
  }, [editId, editing, onClose])

  return {
    onClose,
    canEdit,
    confirmDelete,
    setConfirmDelete,
    confirmPastEndDate,
    setConfirmPastEndDate,
    writing,
    pending,
    setPending,
    isCurrentDraft,
    data,
    ...actions,
    addActivity,
    mode,
    dateStyle,
    companyWorkingDays,
    placeholdersEnabled,
    externalEnabled,
    inlineActivityCreateEnabled,
    showTaskFieldInSchedule,
    today,
    isDays,
    isBlocks,
    editId,
    create,
    editing,
    resourcesById,
    seed,
    fieldError,
  }
}

function useAllocationForm(context: ReturnType<typeof useAllocationDialogInputs>) {
  const { data, resourcesById, mode, companyWorkingDays, today, fieldError } = context
  const [form, dispatch] = useReducer(
    allocationFormReducer,
    { seed: context.seed, today },
    initAllocationForm
  )
  const { repeat, repeatUntil, changeRepeat, changeRepeatUntil } = useRepeatUntil<RepeatSelection>(
    form.startDate,
    resolveDefaultRepeatUntilDate
  )
  const draft = useMemo(
    () =>
      deriveAllocationDraft(
        { ...form, repeat, repeatUntil },
        { activities: data.activities, resourcesById, mode, companyWorkingDays, today }
      ),
    [form, repeat, repeatUntil, data.activities, resourcesById, mode, companyWorkingDays, today]
  )
  const setters = useMemo(() => buildFormSetters(dispatch), [])
  const addInlineActivity = async () => {
    if (!context.canEdit) return
    const name = form.newActivityName
    const cleanActivityName = parseText(name, fieldError.fail, {
      field: 'newactivity',
      requiredMessage: m.form_allocation_err_new_activity_name(),
      requireNameCharacters: true,
    })
    if (cleanActivityName === null) return
    const { selectionVersion } = form
    try {
      const activity = await context.addActivity({
        name: cleanActivityName,
        ...buildActivityScope(form.projectSelection),
      })
      if (activity.kind === 'blocked') return
      const { id, name: createdName, kind, projectId } = activity.value
      dispatch({
        type: 'activityCreated',
        option: { value: id, label: createdName, kind, ...(projectId ? { projectId } : {}) },
        selectionVersion,
        name,
      })
    } catch (error) {
      // Report inline-creation failure without treating the new target as successfully selected.
      fieldError.fail(
        null,
        error instanceof Error ? error.message : m.form_allocation_err_save_failed()
      )
    }
  }
  const changeAssignee = (resourceId: string) => {
    fieldError.clear()
    const resource = resourcesById.get(resourceId)
    const lockedProjectId =
      resource?.kind === 'placeholder' ? (resource.projectId ?? undefined) : undefined
    dispatch({ type: 'assignee', resourceId, lockedProjectId })
  }
  const changeProject = (projectSelection: string) => {
    fieldError.clear()
    dispatch({ type: 'project', projectSelection })
  }
  return {
    form,
    draft,
    setters,
    repeat: {
      repeat,
      onRepeatChange: changeRepeat,
      repeatUntil,
      onRepeatUntilChange: changeRepeatUntil,
    },
    addInlineActivity,
    changeAssignee,
    changeProject,
  }
}

function buildFormSetters(dispatch: Dispatch<AllocationFormAction>) {
  return {
    setStartDate: (value: ISODate) => dispatch({ type: 'set', field: 'startDate', value }),
    setEndDate: (value: ISODate) => dispatch({ type: 'set', field: 'endDate', value }),
    setHoursPerDay: (value: number) => dispatch({ type: 'set', field: 'hoursPerDay', value }),
    setStatus: (value: AllocationStatus) => dispatch({ type: 'set', field: 'status', value }),
    setNote: (value: string) => dispatch({ type: 'note', value }),
    setTask: (value: string) => dispatch({ type: 'set', field: 'task', value }),
    setIgnoreWorkingDays: (value: boolean) =>
      dispatch({ type: 'set', field: 'ignoreWorkingDays', value }),
    setDaysOver: (value: number) => dispatch({ type: 'set', field: 'daysOver', value }),
    setDaysOfWork: (value: number) => dispatch({ type: 'set', field: 'daysOfWork', value }),
    setNewActivityName: (value: string) =>
      dispatch({ type: 'set', field: 'newActivityName', value }),
    setActivityId: (activityId: string) => dispatch({ type: 'activity', activityId }),
  }
}

function useFieldOptions(
  context: ReturnType<typeof useAllocationDialogInputs>,
  form: AllocationFormState,
  selectedResource: Resource | undefined
) {
  const { data, placeholdersEnabled, externalEnabled } = context
  const { resourceId, projectSelection, inlineActivityOption } = form
  const lockedProjectId =
    selectedResource?.kind === 'placeholder' ? (selectedResource.projectId ?? undefined) : undefined
  const activityScope = buildActivityScope(projectSelection)
  const baseActivityOptions = useMemo(
    () =>
      buildActivityOptions({
        activities: data.activities,
        phases: data.phases,
        projects: data.projects,
        kind: activityScope.kind,
        projectId: activityScope.projectId,
      }),
    [activityScope.kind, activityScope.projectId, data.activities, data.phases, data.projects]
  )
  const activityOptions = useMemo(
    () => addInlineOption(baseActivityOptions, inlineActivityOption, projectSelection),
    [baseActivityOptions, inlineActivityOption, projectSelection]
  )
  return {
    // Keep an allocation's current assignee available during editing even when the company hides that resource kind, or saving could silently reassign the work.
    resourceOptions: buildResourceOptions({
      resources: data.resources,
      selectedResourceId: resourceId,
      placeholdersEnabled,
      externalEnabled,
    }),
    projectOptions: buildProjectOptions(data, lockedProjectId),
    activityScope,
    activityOptions,
  }
}

/** Coordinates allocation dialog fields, validation, and submission. */
export function useAllocationDialogState(props: AllocationDialogProps) {
  const context = useAllocationDialogInputs(props)
  const formState = useAllocationForm(context)
  const options = useFieldOptions(context, formState.form, formState.draft.target.selectedResource)
  return buildDialogState(context, formState, options)
}

function buildDialogState(
  context: ReturnType<typeof useAllocationDialogInputs>,
  formState: ReturnType<typeof useAllocationForm>,
  options: ReturnType<typeof useFieldOptions>
) {
  const { form, draft, setters } = formState
  const { target, schedule } = draft
  const { fieldError } = context
  const draftContext = {
    data: context.data,
    create: context.create,
    editing: context.editing,
    mode: context.mode,
    isDays: context.isDays,
    isBlocks: context.isBlocks,
    dateStyle: context.dateStyle,
    initialDaysOver: context.seed.initialDaysOver,
  }
  const repeatExpansion = buildRepeatExpansion({ target, schedule, context: draftContext })
  const { submit, confirmSubmit, onDuplicate, confirmDuplicate, onDelete } =
    createAllocationIntents({
      target,
      schedule,
      context: {
        ...draftContext,
        fail: fieldError.fail,
        canEdit: context.canEdit,
        onClose: context.onClose,
        setConfirmDelete: context.setConfirmDelete,
        today: context.today,
        setConfirmPastEndDate: context.setConfirmPastEndDate,
        writing: context.writing,
        setPending: context.setPending,
        isCurrentDraft: context.isCurrentDraft,
        addAllocation: context.addAllocation,
        addRepeatedAllocation: context.addRepeatedAllocation,
        duplicateAllocation: context.duplicateAllocation,
        updateAllocation: context.updateAllocation,
        deleteAllocation: context.deleteAllocation,
        deleteAllocationSeriesFrom: context.deleteAllocationSeriesFrom,
        setNotice: context.setNotice,
      },
    })
  // A typed span can produce an invalid date; guard formatWeekdayScheduleDate() to avoid crashing the dialog.
  const endDateHint = Number.isNaN(parseDate(schedule.effEndDate).getTime())
    ? null
    : formatWeekdayScheduleDate(schedule.effEndDate, context.dateStyle)

  const createName = resolveCreateName({
    isCreate: context.create !== undefined,
    resource: context.seed.initialResource,
  })
  const repeatLastStart = repeatExpansion?.startDates.at(-1)
  return {
    shell: {
      editing: context.editing,
      createName,
      onClose: context.onClose,
      submit,
      clear: fieldError.clear,
    },
    targetFields: {
      create: context.create,
      resourceId: form.resourceId,
      onAssigneeChange: formState.changeAssignee,
      resourceOptions: options.resourceOptions,
      isPlaceholder: target.selectedResource?.kind === 'placeholder',
      projectSelection: form.projectSelection,
      onProjectChange: formState.changeProject,
      projectOptions: options.projectOptions,
      activityId: form.activityId,
      setActivityId: setters.setActivityId,
      activityOptions: options.activityOptions,
      inlineActivityCreateEnabled: context.inlineActivityCreateEnabled,
      canEdit: context.canEdit,
      newActivityName: form.newActivityName,
      setNewActivityName: setters.setNewActivityName,
      activityScope: options.activityScope,
      onAddActivity: formState.addInlineActivity,
      errorField: fieldError.errorField,
      errorId: fieldError.errorId,
    },
    scheduleFields: {
      ...setters,
      ...formState.repeat,
      startDate: form.startDate,
      endDate: form.endDate,
      hoursPerDay: form.hoursPerDay,
      status: form.status,
      note: form.note,
      task: form.task,
      ignoreWorkingDays: form.ignoreWorkingDays,
      daysOver: form.daysOver,
      daysOfWork: form.daysOfWork,
      usesTypedDateRange: schedule.usesTypedDateRange,
      isExternal: schedule.isExternal,
      isDays: context.isDays,
      effHoursPerDay: schedule.effHoursPerDay,
      maximumDaysOver: schedule.maximumDaysOver,
      daysOverDisabled: schedule.daysOverDisabled,
      repeatUntilMinimum: schedule.repeatUntilMinimum,
      repeatUntilMaximum: schedule.repeatUntilMaximum,
      showTaskFieldInSchedule: context.showTaskFieldInSchedule,
      endDateHint,
      create: context.create,
      repeatExpansion,
      repeatLastStart,
      error: fieldError.error,
      errorField: fieldError.errorField,
      errorId: fieldError.errorId,
    },
    footer: {
      pending: context.pending,
      editing: context.editing,
      canEdit: context.canEdit,
      confirmDelete: context.confirmDelete,
      setConfirmDelete: context.setConfirmDelete,
      onDelete,
      onDuplicate,
      onClose: context.onClose,
    },
    pastEndDateConfirm: {
      open: context.confirmPastEndDate !== null,
      pending: context.pending,
      onConfirm: () => {
        const action = context.confirmPastEndDate
        context.setConfirmPastEndDate(null)
        if (action === 'duplicate') confirmDuplicate()
        else confirmSubmit()
      },
      onCancel: () => context.setConfirmPastEndDate(null),
    },
  }
}

type ResolveCreateNameOptions = {
  isCreate: boolean
  resource: Parameters<typeof resolveResourceDisplayName>[0] | undefined
}
function resolveCreateName({ isCreate, resource }: ResolveCreateNameOptions) {
  if (!isCreate) return undefined
  return resource
    ? resolveResourceDisplayName(resource)
    : m.form_allocation_advisory_resource_name()
}

/** State and handlers returned to the allocation dialog view. */
export type AllocationDialogState = ReturnType<typeof useAllocationDialogState>
