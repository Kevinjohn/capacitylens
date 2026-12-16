import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import MultipleCompaniesException from '#exceptions/multiple_companies_exception'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { CompanyDirectoryService } from '#services/company_directory_service'
import CompanySummaryTransformer from '#transformers/company_summary_transformer'

/** Returns the companies this user may enter, or 409 while the installation has more than one. */
@inject()
export default class CompaniesController {
  #currentActor: CurrentActorService
  #companyDirectory: CompanyDirectoryService

  constructor(currentActor: CurrentActorService, companyDirectory: CompanyDirectoryService) {
    this.#currentActor = currentActor
    this.#companyDirectory = companyDirectory
  }

  async index({ signIn, serialize }: HttpContext) {
    const summaries = await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
      this.#companyDirectory.listEnterableCompanies(actor.userId, trx)
    )
    if (summaries === null) {
      throw new MultipleCompaniesException(
        'This installation has more than one company. Contact the administrator to resolve it.'
      )
    }
    return serialize(CompanySummaryTransformer.transform(summaries))
  }
}
