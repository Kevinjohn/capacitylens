import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import { listOrderedWeekdays } from '@capacitylens/shared/lib/workingWeek'
import { useId } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCan, useCanEdit, useRole } from '@/auth/permissionContext'
import { resolveErrorMessage } from '@/lib/errorMessage'
import {
  canCreateInlineActivity,
  hasVisibleTaskFieldInSchedule,
  hasDisciplinesEnabled,
  hasExternalResourcesEnabled,
  hasPlaceholdersEnabled,
  listCompanyWorkingDays,
  resolveCapacityOverviewAccess,
  resolveDateStyle,
  resolveLanguage,
  resolveSchedulingMode,
  resolveTimeZone,
  resolveWeekStart,
} from '@/store/selectors'
import type { StoreState } from '@/store/types'
import { useStore } from '@/store/useStore'

function useDisplayPreferences() {
  return {
    theme: useStore((state) => state.theme),
    setTheme: useStore((state) => state.setTheme),
    utilisationPrefs: useStore((state) => state.utilisationPrefs),
    setUtilisationPref: useStore((state) => state.setUtilisationPref),
    barLabelPrefs: useStore((state) => state.barLabelPrefs),
    setBarLabelPref: useStore((state) => state.setBarLabelPref),
    minimiseWeekends: useStore((state) => state.minimiseWeekends),
    setMinimiseWeekends: useStore((state) => state.setMinimiseWeekends),
  }
}

type CompanySettingSelector<T> = (data: StoreState['data'], companyId: string | null) => T

/** Subscribes to one active-company setting rather than to all of the store's data. */
function useCompanySetting<T>(selector: CompanySettingSelector<T>): T {
  return useStore((state) => selector(state.data, state.activeCompanyId))
}

function useSchedulingSettings() {
  const weekStartsOn = useCompanySetting(resolveWeekStart)
  return {
    schedulingMode: useCompanySetting(resolveSchedulingMode),
    weekStartsOn,
    // The working-day list is rebuilt on every read, so compare it by content.
    workingDays: useStore(useShallow(listShownWorkingDays)),
    workingDayOrder: listOrderedWeekdays(weekStartsOn),
    language: useCompanySetting(resolveLanguage),
    timezone: useCompanySetting(resolveTimeZone),
    disciplinesEnabled: useCompanySetting(hasDisciplinesEnabled),
    placeholdersEnabled: useCompanySetting(hasPlaceholdersEnabled),
    externalEnabled: useCompanySetting(hasExternalResourcesEnabled),
    inlineActivityCreateEnabled: useCompanySetting(canCreateInlineActivity),
    showTaskFieldInSchedule: useCompanySetting(hasVisibleTaskFieldInSchedule),
    capacityOverviewAccess: useCompanySetting(resolveCapacityOverviewAccess),
    dateStyle: useCompanySetting(resolveDateStyle),
  }
}

/** Combines current permissions, company preferences, and section actions for settings. */
export function useSettingsViewModel() {
  const workingDaysMinimumId = useId()
  const canEdit = useCanEdit()
  const canChangeLanguage = useCan('company:language')
  const role = useRole()
  const activeCompany = useStore(
    (state) => state.data.companies.find((company) => company.id === state.activeCompanyId) ?? null
  )
  const updateCompany = useStore((state) => state.updateCompany)
  const setNotice = useStore((state) => state.setNotice)
  const display = useDisplayPreferences()
  const scheduling = useSchedulingSettings()
  const updateSetting = async (patch: Parameters<typeof updateCompany>[1]) => {
    if (!activeCompany) return
    try {
      await updateCompany(activeCompany.id, patch)
    } catch (error) {
      // Surface the rejected settings write so controls cannot imply a saved value.
      setNotice(resolveErrorMessage(error), 'error')
    }
  }

  return {
    activeCompany,
    display,
    scheduling,
    workingDaysMinimumId,
    canEdit,
    canChangeLanguage,
    canManageCapacityOverviewAccess: isOwnerOrAdmin(role),
    updateSetting,
  }
}

/** Includes this person's unanswered saves, so a quick second click builds on the first. */
function listShownWorkingDays(state: StoreState) {
  const { phase } = state.planning
  const pending = phase.kind === 'writing' ? [phase.write, ...(phase.queued ?? [])] : []
  const saving = pending
    .map(({ execution: { intent } }) =>
      intent.operation === 'settings.update' ? intent.changes.workingDays : null
    )
    .findLast((days) => days != null)
  return saving ?? listCompanyWorkingDays(state.data, state.activeCompanyId)
}
