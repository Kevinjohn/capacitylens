import { useRef, useState } from 'react'
import { gettingStartedApi } from '@/account/gettingStartedApi'
import {
  dismissProductOrientation,
  hasDismissedProductOrientation,
  NO_ACTIVE_COMPANY_SEGMENT,
  resolveProductOrientationSubject,
} from '@/lib/productOrientation'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'
import { APP_NAME } from '@capacitylens/shared/brand'

/** Tracks which product orientation prompts remain relevant to the current user and company. */
export function useProductOrientation(input: { userId: string | null; companyId: string | null }) {
  const subjectId = resolveProductOrientationSubject(input)
  const companyId = input.companyId ?? NO_ACTIVE_COMPANY_SEGMENT
  const scope = `${subjectId}\u0000${companyId}`
  const serverDismissed = useStore((state) => {
    if (input.companyId === null || input.userId === null) return null
    if (state.planning.context?.companyId !== input.companyId) return null
    if (state.planning.access?.actorId !== input.userId) return null
    return state.planning.orientationDismissed ?? null
  })
  const awaitingServerOrientation = useStore((state) => {
    if (input.companyId === null || input.userId === null) return false
    return state.planning.phase.kind === 'loading' && state.planning.orientationDismissed === null
  })
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const [visibilityOverrides, setVisibilityOverrides] = useState<Record<string, boolean>>({})
  const [focusRequest, setFocusRequest] = useState({ sequence: 0, delayMs: 0 })
  const triggerRef = useRef<{ scope: string; element: HTMLButtonElement } | null>(null)
  const dismissed = serverDismissed === true || hasDismissedProductOrientation(subjectId, companyId)
  const visible = visibilityOverrides[scope] ?? (!dismissed && !awaitingServerOrientation)

  const show = (trigger: HTMLButtonElement, delayMs = 0) => {
    triggerRef.current = { scope, element: trigger }
    setVisibilityOverrides((current) => ({ ...current, [scope]: true }))
    setFocusRequest((current) => ({ sequence: current.sequence + 1, delayMs }))
  }
  const dismiss = () => {
    dismissProductOrientation(subjectId, companyId)
    setVisibilityOverrides((current) => ({ ...current, [scope]: false }))
    if (input.companyId !== null && input.userId !== null && !masqueradeActive) {
      useStore.setState((state) =>
        state.planning.context?.companyId === input.companyId &&
        state.planning.access?.actorId === input.userId
          ? { planning: { ...state.planning, orientationDismissed: true } }
          : {}
      )
      void gettingStartedApi.dismissOrientation(input.companyId).catch((error) => {
        // The banner stays hidden in this browser; say the dismissal was not saved for the others.
        console.warn('ProductOrientation: could not persist dismissal on server', error)
        useStore
          .getState()
          .setNotice(m.product_orientation_dismiss_failed({ app: APP_NAME }), 'error')
      })
    }
    const trigger = triggerRef.current?.scope === scope ? triggerRef.current.element : null
    triggerRef.current = null
    trigger?.focus()
  }

  return { dismiss, focusRequest, scope, settled: !awaitingServerOrientation, show, visible }
}
