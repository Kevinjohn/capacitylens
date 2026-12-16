import type { HttpContext } from '@adonisjs/core/http'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'

/** The caller's own admission status, reachable before admission. */
export default class AdmissionController {
  async show({ auth, serialize }: HttpContext) {
    const { decision } = await admission.current(await auth.use('web').current())
    return serialize({ decision })
  }
}
