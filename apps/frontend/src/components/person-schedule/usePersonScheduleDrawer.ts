import { useCallback, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { AppData, ID } from '@capacitylens/shared/types/entities'
import { useLocale } from '@/i18n'
import { useStore } from '@/store/useStore'
import { resolvePersonScheduleIdentity, usePersonSchedule } from './usePersonSchedule'

interface PersonScheduleSelection {
  companyId: ID
  resourceId: ID
}

type PersonScheduleDrawer =
  { kind: 'closed' } | { kind: 'open'; selection: PersonScheduleSelection }

/** Coordinates opening and closing a resource schedule drawer. */
export function usePersonScheduleDrawer({
  data,
  fallbackRef,
}: {
  data: AppData
  fallbackRef: RefObject<HTMLDivElement | null>
}) {
  const [drawer, setDrawer] = useState<PersonScheduleDrawer>({ kind: 'closed' })
  // The sheet restores focus after the schedule selection has been cleared.
  const openerRef = useRef<HTMLButtonElement | null>(null)
  const selection = drawer.kind === 'open' ? drawer.selection : null
  const schedule = usePersonSchedule({
    companyId: selection?.companyId ?? null,
    resourceId: selection?.resourceId ?? null,
  })
  const activeLocale = useLocale()
  const titlesByResourceId = useMemo(() => {
    void activeLocale
    return new Map(
      data.resources.map((resource) => [resource.id, resolvePersonScheduleIdentity(resource, data)])
    )
  }, [data, activeLocale])
  const viewSchedule = useCallback((resourceId: ID, opener: HTMLButtonElement) => {
    const companyId = useStore.getState().activeCompanyId
    if (!companyId) return
    openerRef.current = opener
    setDrawer({ kind: 'open', selection: { companyId, resourceId } })
  }, [])
  const setOpen = useCallback((open: boolean) => {
    // Opening requires a resource and its trigger, supplied by viewSchedule.
    if (!open) setDrawer({ kind: 'closed' })
  }, [])
  const restoreFocus = useCallback(() => {
    const opener = openerRef.current
    if (!opener) return
    openerRef.current = null
    const target = opener.isConnected ? opener : fallbackRef.current
    target?.focus({ preventScroll: true })
  }, [fallbackRef])
  return {
    open: drawer.kind === 'open',
    schedule,
    setOpen,
    restoreFocus,
    titlesByResourceId,
    viewSchedule,
  }
}
