import { useEffect, useRef, useState } from 'react'
import type { useNavigate } from 'react-router'
import { clearJoinedCompanyHandoff, readJoinedCompanyHandoff } from '@/lib/joinedCompanyHandoff'
import { masqueradeModel } from '@/auth/masqueradeModelInstance'
import type { StoreState } from '@/store/types'

interface CompanyEntryInput {
  companySummaries: StoreState['companySummaries']
  companySummariesComplete: boolean
  activeCompanyId: StoreState['activeCompanyId']
  hash: string
  hydrated: boolean
  navigate: ReturnType<typeof useNavigate>
  pathname: string
  search: string
}

/**
 * Strips any one-time `?joinedCompany=` handoff from the URL and enters the installation's
 * sole company once hydrated and verified.
 */
export function useCompanyEntry({
  companySummaries,
  companySummariesComplete,
  activeCompanyId,
  hash,
  hydrated,
  navigate,
  pathname,
  search,
}: CompanyEntryInput): void {
  const [joinedCompanyId] = useState(() => readJoinedCompanyHandoff(search))
  const urlCleaned = useRef(false)
  const handoffConsumed = useRef(false)
  const initialActiveCompanyId = useRef(activeCompanyId)
  const autoEntered = useRef(false)

  useEffect(() => {
    if (!joinedCompanyId || urlCleaned.current) return
    urlCleaned.current = true
    void navigate({ pathname, search: clearJoinedCompanyHandoff(search), hash }, { replace: true })
  }, [hash, joinedCompanyId, navigate, pathname, search])

  useEffect(() => {
    if (activeCompanyId !== null) autoEntered.current = false
    if (!hydrated) return

    if (joinedCompanyId && !handoffConsumed.current) {
      const selectedElsewhere =
        activeCompanyId !== null &&
        activeCompanyId !== joinedCompanyId &&
        activeCompanyId !== initialActiveCompanyId.current
      if (selectedElsewhere) {
        handoffConsumed.current = true
      } else if (companySummaries.some((company) => company.id === joinedCompanyId)) {
        handoffConsumed.current = true
        void masqueradeModel.transitionCompany(joinedCompanyId)
        return
      }
    }

    if (autoEntered.current || activeCompanyId !== null || !companySummariesComplete) return
    if (companySummaries.length !== 1) return
    const soleCompany = companySummaries[0]
    if (!soleCompany || soleCompany.roleStatus === 'unavailable') return
    autoEntered.current = true
    void masqueradeModel.transitionCompany(soleCompany.id)
  }, [companySummaries, companySummariesComplete, activeCompanyId, hydrated, joinedCompanyId])
}
