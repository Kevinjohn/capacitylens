import { useAuth } from '@/auth/authContext'
import { useStore } from '@/store/useStore'
import type { ApiQueryScope } from './queryClient'

/** The identity scope of the signed-in user, active company and view-as projection. */
export function useQueryScope(): ApiQueryScope {
  const { user } = useAuth()
  const companyId = useStore((state) => state.activeCompanyId)
  const masqueradeToken = useStore((state) =>
    state.masquerade.kind === 'active' ? state.masquerade.state.token : null
  )
  return { userId: user?.id ?? null, companyId, masqueradeToken }
}
