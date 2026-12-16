import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useAuth } from '@/auth/authContext'
import { useStore } from '@/store/useStore'
import { clearQueryCacheForScopeChange } from './queryClient'
import type { ApiQueryScope } from './queryClient'

const previousScopeByCache = new WeakMap<QueryClient, ApiQueryScope>()

/** Clears server data when its user, active company, or masquerade projection changes. */
export function QueryCacheLifecycle() {
  const cache = useQueryClient()
  const { user } = useAuth()
  const companyId = useStore((state) => state.activeCompanyId)
  const masqueradeToken = useStore((state) =>
    state.masquerade.kind === 'active' ? state.masquerade.state.token : null
  )
  const userId = user?.id ?? null
  useEffect(() => {
    const scope = { userId, companyId, masqueradeToken }
    const previousScope = previousScopeByCache.get(cache)
    if (previousScope) clearQueryCacheForScopeChange(cache, previousScope, scope)
    previousScopeByCache.set(cache, scope)
  }, [cache, userId, companyId, masqueradeToken])

  return null
}
