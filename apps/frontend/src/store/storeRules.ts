import type { StoreApi } from 'zustand'
import { getOwned as findOwnedIn } from '@capacitylens/shared/domain/mutations'
import { m } from '@/i18n'
import { canWritePlanning } from '@/data/planning/planningAccess'
import type { AppData, Entity, ID, ScopedEntityKey } from '@capacitylens/shared/types/entities'
import type { Patch, StoreState } from './types'

const applyPatch = <T extends Entity>(row: T, patch: Patch<T>): T => {
  const next = { ...row, ...patch }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) Object.assign(next, { [key]: null })
  }
  return next
}

/** Create the company-scoping, write-access and patch rules shared by canonical planning actions. */
export function createStoreRules(get: StoreApi<StoreState>['getState']) {
  // Every scoped add* stamps the active company. A non-null selection alone is insufficient. The
  // company must either exist in the published data or in the server-authorised summaries while a
  // switch is loading its set. Typed intent scope and revision checks still check writes; this
  // rule only prevents stamping an orphan companyId into the set.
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

  // Refuse writes during masquerade or unless the last accepted planning read may write.
  // Return a notice instead of throwing because callers use this rule for interactive mutations.
  const isBlockedByViewer = (): boolean => {
    const state = get()
    if (state.masquerade.kind !== 'inactive') {
      state.setNotice(m.notice_masquerade_read_only(), 'error')
      return true
    }
    if (canWritePlanning(state.planning.access)) return false
    let message = m.notice_viewer_read_only()
    if (state.planning.access === null) {
      message =
        state.planning.phase.kind === 'failed'
          ? m.access_unavailable_summary()
          : m.access_checking_summary()
    }
    state.setNotice(message, 'error')
    return true
  }

  const resolveOwnedRow = <K extends ScopedEntityKey>(
    data: AppData,
    key: K,
    id: ID
  ): AppData[K][number] | null => findOwnedIn({ data, companyId: requireCompany(), key, id })

  return { applyPatch, requireCompany, isBlockedByViewer, resolveOwnedRow }
}

/** The rules exposed to store slices. */
export type StoreRules = ReturnType<typeof createStoreRules>
