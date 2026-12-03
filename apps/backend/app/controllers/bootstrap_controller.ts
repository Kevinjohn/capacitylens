import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { BootstrapService } from '#services/auth/bootstrap_service'

/** Returns initial masquerade, session and company-directory state in one boot read. */
@inject()
export default class BootstrapController {
  #bootstrap: BootstrapService

  constructor(bootstrap: BootstrapService) {
    this.#bootstrap = bootstrap
  }

  async show({ signIn, serialize }: HttpContext) {
    return serialize(await this.#bootstrap.read(signIn))
  }
}
