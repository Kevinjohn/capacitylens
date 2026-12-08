import { createTuyau, TuyauNetworkError } from '@tuyau/core/client'
import { createTuyauReactQueryClient } from '@tuyau/react-query'
import { QueryClient } from '@tanstack/react-query'
import type { RequestArgs, ResponseOf } from '@tuyau/core/types'
import { registry } from '@capacitylens/backend/registry'
import { fetchApi } from '@/api/fetchApi'
import {
  decodeBody,
  readApiFailure,
  unreadableFailure,
  UNREADABLE_JSON,
  UnreadableResponseError,
} from './productHttpError'
import type { ApiFailure } from './productHttpError'

/** Identifies the user and read projection that owns a cached API result. */
export interface ApiQueryScope {
  userId: string | null
  companyId: string | null
  masqueradeGeneration: number
}

/**
 * The shared cache used by the application and its API query hooks. A write is sent even when the
 * browser reports offline, so it fails visibly instead of pausing until reconnection.
 */
export const queryClient = new QueryClient({
  defaultOptions: { mutations: { networkMode: 'always' } },
})

/** The session check's key. It belongs to no user or company scope, so scope clears keep it. */
export const AUTH_STATUS_QUERY_KEY = ['auth', 'status'] as const

const isAuthStatusQuery = (queryKey: readonly unknown[]) =>
  queryKey[0] === AUTH_STATUS_QUERY_KEY[0] && queryKey[1] === AUTH_STATUS_QUERY_KEY[1]

/** Removes every cached read and mutation except the session check, which outlives each scope. */
export function clearScopedQueries(cache: QueryClient = queryClient): void {
  cache.removeQueries({ predicate: (query) => !isAuthStatusQuery(query.queryKey) })
  cache.getMutationCache().clear()
}

/** Absolute base URL for Tuyau so slash-free routes stay rooted at the site origin. */
const API_CLIENT_BASE = typeof window === 'undefined' ? 'http://localhost' : window.location.origin

/**
 * A request's own fetchApi deadline and response observer. Ky hands an option it does not know to
 * the fetch function, which is how these reach the client's fetch hook.
 */
interface ApiFetchInit extends RequestInit {
  apiTimeoutMs?: number | null
  apiOnResponse?: (response: Response) => void
}

/** The typed product API transport. Keep session, timeout, and masquerade handling at the existing fetch boundary. */
export const client = createTuyau({
  baseUrl: API_CLIENT_BASE,
  registry,
  credentials: 'include',
  retry: 0,
  timeout: false,
  // An unreadable JSON body reads as `UNREADABLE_JSON`, so a refusal keeps its status and the
  // caller's fallback, and a JSON `null` stays a value.
  parseJson: (text) => {
    try {
      return JSON.parse(text) as unknown
    } catch {
      return UNREADABLE_JSON
    }
  },
  // Tuyau carries cancellation on a Request; fetchApi composes its timeout from init.signal.
  fetch: async (input, init) => {
    const { apiTimeoutMs, apiOnResponse, ...requestInit } = (init ?? {}) as ApiFetchInit
    const response = await fetchApi(
      input,
      {
        ...requestInit,
        signal: requestInit.signal ?? (input instanceof Request ? input.signal : null),
      },
      apiTimeoutMs
    )
    apiOnResponse?.(response)
    return response
  },
})

/** Typed route queries and mutation options generated from the backend registry. */
export const api = createTuyauReactQueryClient({ client })

/** The generated backend route registry, keyed by route name. */
export type ProductRoutes = typeof registry.routes

/** The `mutateAsync` of `useMutation(api.<route>.mutationOptions())` for one named route. */
export type RouteMutation<Name extends keyof ProductRoutes> = (
  args: RequestArgs<ProductRoutes[Name]>
) => Promise<ResponseOf<ProductRoutes[Name]>>

/** A route's decoded success body with its status and headers, or the server's refusal. */
export type ApiResult<T> =
  { ok: true; status: number; data: T; headers: Headers } | { ok: false; failure: ApiFailure }

/**
 * Send a named request through the typed client. A refusal comes back as its status and error
 * entry; `timeoutMs` replaces the interactive deadline, and null disables it.
 *
 * @throws The native fetch or abort failure when no response arrives, and an
 *   `UnreadableResponseError` for a success whose body cannot be read or decoded.
 */
export function requestApi<Name extends keyof ProductRoutes>(
  name: Name,
  args: RequestArgs<ProductRoutes[Name]>,
  timeoutMs?: number | null
): Promise<ApiResult<ResponseOf<ProductRoutes[Name]>>> {
  return readSentRequest(
    async (apiOnResponse) => {
      const [data, error] = await client
        .request(name, {
          ...args,
          ...(timeoutMs === undefined ? {} : { apiTimeoutMs: timeoutMs }),
          apiOnResponse,
        })
        .safe()
      return error === null ? { sent: true, data } : { sent: false, error }
    },
    // A caller that names a response type reads the body as it asked.
    args.responseType === undefined
  )
}

/**
 * Send a request through a generated route mutation, the `mutateAsync` of
 * `useMutation(api.<route>.mutationOptions())`, and answer it as `requestApi` does.
 *
 * @throws As `requestApi` throws.
 */
export function requestMutation<Args extends object, Data>(
  mutate: (args: Args) => Promise<Data>,
  args: NoInfer<Args>
): Promise<ApiResult<Data>> {
  return readSentRequest(
    (apiOnResponse) =>
      mutate({ ...args, apiOnResponse }).then(
        (data) => ({ sent: true, data }) as const,
        (error: unknown) => ({ sent: false, error }) as const
      ),
    true
  )
}

/**
 * Reads one sent request, given the observer it hands to the client's fetch hook so the response
 * status and headers stay known.
 */
async function readSentRequest<Data>(
  send: (
    apiOnResponse: (response: Response) => void
  ) => Promise<{ sent: true; data: Data } | { sent: false; error: unknown }>,
  decode: boolean
): Promise<ApiResult<Data>> {
  let received: Response | undefined
  const answer = await send((response) => {
    received = response
  })
  if (!answer.sent) {
    const { error } = answer
    const failure = readApiFailure(error)
    if (failure) return { ok: false, failure }
    // A response arrived, but its body failed to stream; it keeps its status.
    if (received) {
      if (!received.ok) return { ok: false, failure: unreadableFailure(received.status) }
      throw new UnreadableResponseError(received.status)
    }
    throw error instanceof TuyauNetworkError ? error.cause : error
  }
  const { data } = answer
  if (data === UNREADABLE_JSON) {
    throw new UnreadableResponseError(received?.status ?? 200)
  }
  return {
    ok: true,
    status: received?.status ?? 200,
    // Sound: a JSON body the client read as text decodes to the same body.
    data: decode ? (decodeBody(data) as Data) : data,
    headers: received?.headers ?? new Headers(),
  }
}

/** Prefix a Tuyau route key with the identity scope that is allowed to observe its result. */
export function buildScopeQueryKey<const T extends readonly unknown[]>(
  scope: ApiQueryScope,
  routeKey: T
) {
  return [
    'capacitylens',
    scope.userId,
    scope.companyId,
    scope.masqueradeGeneration,
    ...routeKey,
  ] as const
}

/** Remove every cached result before a different user or company projection can render. */
export function clearQueryCacheForScopeChange(
  cache: QueryClient,
  previous: ApiQueryScope,
  next: ApiQueryScope
): boolean {
  if (
    previous.userId === next.userId &&
    previous.companyId === next.companyId &&
    previous.masqueradeGeneration === next.masqueradeGeneration
  ) {
    return false
  }
  clearScopedQueries(cache)
  return true
}

/**
 * Wraps a Tuyau `api.<route>.queryOptions(...)` object with the active identity scope key so
 * cached results never leak across users, companies, roles, or masquerade states.
 */
export function scopedQueryOptions<TOptions extends { queryKey: readonly unknown[] }>(
  options: TOptions,
  scope: ApiQueryScope,
  extraKey: readonly unknown[] = []
): TOptions {
  return {
    ...options,
    queryKey: buildScopeQueryKey(scope, [...options.queryKey, ...extraKey]),
  }
}

/**
 * Combines a Tuyau `api.<route>.queryOptions(...)` key with a custom `queryFn` and identity scope
 * key for reads that perform multi-page loops or custom error classification.
 */
export function scopedRouteQuery<TData>(
  options: { queryKey: readonly unknown[] },
  scope: ApiQueryScope,
  queryFn: (context: { signal: AbortSignal }) => Promise<TData>,
  extra: {
    enabled?: boolean
    gcTime?: number
    retry?: boolean | number
    refetchOnWindowFocus?: boolean
    refetchOnReconnect?: boolean
    extraKey?: readonly unknown[]
  } = {}
) {
  const { extraKey = [], ...queryOptions } = extra
  return {
    ...queryOptions,
    queryKey: buildScopeQueryKey(scope, [...options.queryKey, ...extraKey]),
    queryFn,
  }
}

const routeKeyId = (segment: unknown): string | null =>
  typeof segment === 'string'
    ? segment
    : Array.isArray(segment)
      ? segment.map(String).join('.')
      : null

/** Route keys of the reads that show rows hidden from the planning cache (archived rows). */
const INACTIVE_READ_ROUTES = new Set<string | null>([
  routeKeyId(api.api.planningArchive.show.queryKey({ params: { companyId: '' } })[0]),
])

const TEAM_READ_ROUTE_KEYS = new Set<string | null>([
  routeKeyId(api.api.team.show.queryKey({ params: { companyId: '' } })[0]),
  routeKeyId(api.api.members.index.pathKey()[0]),
])

/** Mark every inactive-row read stale after a lifecycle change so mounted readers refetch. */
export function invalidateInactiveReads(cache: QueryClient): Promise<void> {
  // The route key follows the four scope segments of buildScopeQueryKey.
  return cache.invalidateQueries({
    predicate: ({ queryKey }) => INACTIVE_READ_ROUTES.has(routeKeyId(queryKey[4])),
  })
}

/** Mark every cached team and member list read stale so navigating back to `/team` refetches. */
export function invalidateTeamQueries(cache: QueryClient): Promise<void> {
  // The route key follows the four scope segments of buildScopeQueryKey.
  return cache.invalidateQueries({
    predicate: ({ queryKey }) => TEAM_READ_ROUTE_KEYS.has(routeKeyId(queryKey[4])),
  })
}
