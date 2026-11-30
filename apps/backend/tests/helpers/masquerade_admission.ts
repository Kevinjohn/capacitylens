import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import type { ResolvedContext } from '@kevinjohn/adonisjs-masquerade'

type Admission = { resolve(ctx: HttpContext): Promise<ResolvedContext> }

/** Marks the wrapped runtime, so a later call finds its seam on the container binding itself. */
const seamKey = Symbol('masquerade admission seam')

/**
 * The Masquerade package's request admission as one replaceable `resolve`, so a test can pause or
 * fail a member route after the package admitted it and before the handler runs. `resolve` runs
 * once per request; restore the original when the test ends.
 */
export async function masqueradeAdmission(): Promise<Admission> {
  const runtime = await app.container.make('masquerade.runtime')
  const existing = (runtime as Partial<Record<typeof seamKey, Admission>>)[seamKey]
  if (existing) return existing
  const admission: Admission = {
    resolve: async (ctx) => {
      const admitted = await runtime.admit(ctx)
      return admitted.context
    },
  }
  const resolved = new WeakMap<HttpContext, Promise<ResolvedContext>>()
  const admit = async (ctx: HttpContext) => {
    let pending = resolved.get(ctx)
    if (!pending) {
      pending = admission.resolve(ctx)
      resolved.set(ctx, pending)
    }
    await pending
    return runtime.admit(ctx)
  }
  // Every other member is the runtime's own, called on the runtime so its private state holds.
  const wrapped = new Proxy(runtime, {
    get(target, key) {
      if (key === seamKey) return admission
      if (key === 'admit') return admit
      const value: unknown = Reflect.get(target, key, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
  app.container.bindValue('masquerade.runtime', wrapped)
  return admission
}
