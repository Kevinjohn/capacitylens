import type { useStore } from '@/store/useStore'
import { m } from '@/i18n'

/** The banner shown while viewing as a member, or null when no masquerade is active. */
export function buildMasqueradeBannerContent(
  masquerade: ReturnType<typeof useStore.getState>['masquerade']
) {
  if (masquerade.kind !== 'active') return null
  return {
    label: m.app_masquerading_as({ name: masquerade.state.targetName }),
    deadline: masquerade.state.expiresAt,
    endLabel: m.app_masquerade_end_now(),
  }
}
