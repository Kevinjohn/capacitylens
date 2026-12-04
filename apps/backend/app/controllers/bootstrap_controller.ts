import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { BootstrapService } from '#services/auth/bootstrap_service'
import { showBootstrapValidator } from '#validators/bootstrap'

/** Returns initial masquerade, session and company-directory state in one boot read. */
@inject()
export default class BootstrapController {
  #bootstrap: BootstrapService

  constructor(bootstrap: BootstrapService) {
    this.#bootstrap = bootstrap
  }

  async show({ signIn, request, serialize }: HttpContext) {
    const { companyId, includeCompanies } = await request.validateUsing(showBootstrapValidator)
    return serialize(
      await this.#bootstrap.read(signIn, {
        companyId,
        includeCompanies: includeCompanies !== '0',
      })
    )
  }
}
