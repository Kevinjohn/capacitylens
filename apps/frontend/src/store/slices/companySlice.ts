import type { StateCreator } from 'zustand'
import { m } from '@/i18n'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import { buildClearedSession, resetSchedulerView } from '@/store/storeConstants'
import { readCurrentWeekAnchor } from './schedulerSlice'
import type { StoreState } from '@/store/types'

type CompanySlice = Pick<
  StoreState,
  | 'data'
  | 'activeCompanyId'
  | 'companySummaries'
  | 'companySummariesComplete'
  | 'companySummariesLoadState'
  | 'companySummariesAmbiguous'
  | 'setActiveCompany'
  | 'setCompanySummaries'
>

/** Create single-company selection and directory state for the store. */
export function createCompanySlice(): StateCreator<StoreState, [], [], CompanySlice> {
  return (set, get) => ({
    data: createEmptyAppData(),
    activeCompanyId: null,
    companySummaries: [],
    companySummariesComplete: false,
    companySummariesLoadState: 'idle',
    companySummariesAmbiguous: false,

    setActiveCompany: (rawId) => {
      const known =
        rawId === null ||
        get().data.companies.some((company) => company.id === rawId) ||
        get().companySummaries.some((company) => company.id === rawId)
      const id = known ? rawId : null
      if (!known) {
        console.warn(
          `setActiveCompany: no company with id ${JSON.stringify(rawId)} — clearing selection`
        )
      }
      set((state) => {
        const switching = id !== state.activeCompanyId
        const noticeReset = !known
          ? {
              ...buildClearedSession(),
              notice: { message: m.notice_company_not_found(), tone: 'error' as const },
            }
          : switching
            ? { notice: null, ...buildClearedSession() }
            : {}
        return {
          activeCompanyId: id,
          ...noticeReset,
          ui: resetSchedulerView(
            state.ui,
            readCurrentWeekAnchor(state.data, id, state.planning.today)
          ),
        }
      })
    },

    setCompanySummaries: ({ list, complete = true, ambiguous = false }) => {
      set({
        companySummaries: list,
        companySummariesComplete: complete,
        companySummariesAmbiguous: ambiguous,
        companySummariesLoadState: ambiguous ? 'failed' : 'loaded',
      })
    },
  })
}
