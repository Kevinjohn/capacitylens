import { vi } from 'vitest'
// Load the store and auth graph while the file is collected, as the single AuthProvider test file
// did through its signOut import. Otherwise each file's first freshProvider() call transforms it
// cold inside the 5 s test timeout.
import '@/auth/signOut'

/** A signed-in body defaults to an admitted member so each test states only the gate it exercises. */
const admittedGates = {
  emailVerified: true,
  membershipRequired: false,
  admission: { admitted: true, requirements: {} },
}

export const makeMeResponse = (status: number, body: unknown) =>
  new Response(
    JSON.stringify(
      // A 2xx answer arrives inside the `{ data }` envelope; a refusal carries its own `{ errors }` body.
      status === 200 && body && typeof body === 'object' && !Array.isArray(body)
        ? { data: { ...admittedGates, ...body } }
        : status >= 200 && status < 300
          ? { data: body }
          : body
    ),
    {
      status,
      headers: { 'content-type': 'application/json' },
    }
  )

export const makeBootstrapResponse = (
  status: number,
  body: unknown,
  options?: { masquerade?: unknown; companies?: unknown }
) => {
  if (status === 401) {
    const entry =
      body && typeof body === 'object' && 'errors' in body && Array.isArray(body.errors)
        ? (body.errors[0] as Record<string, unknown> | undefined)
        : undefined
    return new Response(
      JSON.stringify({
        data: {
          masquerade: options?.masquerade ?? { active: false, masqueradeToken: null },
          // The flags pass through unchanged so the parser's fail-closed checks see what the test sent.
          session: {
            authenticated: false,
            needsSetup: entry?.needsSetup,
            passwordResetEmail: entry?.passwordResetEmail,
            allowOpenSignUp: entry?.allowOpenSignUp,
            defaultLanguage: entry?.defaultLanguage,
          },
          companies: null,
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )
  }
  if (status === 200 && body && typeof body === 'object' && !Array.isArray(body)) {
    return new Response(
      JSON.stringify({
        data: {
          masquerade: options?.masquerade ?? { active: false, masqueradeToken: 'idle' },
          session: { authenticated: true, ...admittedGates, ...body },
          companies: options?.companies ?? null,
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )
  }
  return makeMeResponse(status, body)
}

// Each test creates a fresh module graph, so auth context must come from that same graph.
export async function renderFreshProvider(planningTransport: 'fixture' | 'server' = 'fixture') {
  vi.resetModules()
  if (planningTransport === 'fixture') {
    // Re-register against the same fresh module graph as this provider and its fixture store.
    vi.doMock('@/data/planning/planningTransport', async () => {
      const { createTestPlanningTransport } = await import('@/test/createTestPlanningTransport')
      return { createPlanningTransport: createTestPlanningTransport }
    })
  }
  const { AuthProvider } = await import('@/auth/AuthProvider')
  const { useStore } = await import('@/store/useStore')
  const { resetStoreWithCompany } = await import('@/test/fixtures')
  // authContext must come from the same fresh module graph as AuthProvider (which imports it
  // internally): a statically-imported useAuth from before vi.resetModules() would read the
  // context object's default value, not whatever this AuthProvider instance provides.
  const { useAuth } = await import('@/auth/authContext')
  return {
    AuthProvider,
    useStore,
    useAuth,
    resetStoreWithCompany,
  }
}
