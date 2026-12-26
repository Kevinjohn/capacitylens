import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import CompanySetupUnavailableException from '#exceptions/company_setup_unavailable_exception'
import ForbiddenException from '#exceptions/forbidden_exception'
import { buildAccessGrant } from '#services/auth/access_grant'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { CompanyDirectoryService } from '#services/company_directory_service'
import { FirstCompanySetupService } from '#services/first_company_setup_service'
import { InitialCompanyDefaultsService } from '#services/initial_company_defaults_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import CompanySummaryTransformer from '#transformers/company_summary_transformer'
import { createFirstCompanyValidator } from '#validators/first_company_setup'
import capacitylens from '#config/capacitylens'

/** Lists the companies this user may enter and creates additional companies for existing Owners. */
@inject()
export default class CompaniesController {
  #currentActor: CurrentActorService
  #companyDirectory: CompanyDirectoryService
  #authorization: AuthorizationService
  #installationCompany: InstallationCompanyService
  #firstCompanySetup: FirstCompanySetupService
  #initialCompanyDefaults: InitialCompanyDefaultsService

  constructor(
    currentActor: CurrentActorService,
    companyDirectory: CompanyDirectoryService,
    authorization: AuthorizationService,
    installationCompany: InstallationCompanyService,
    firstCompanySetup: FirstCompanySetupService,
    initialCompanyDefaults: InitialCompanyDefaultsService
  ) {
    this.#currentActor = currentActor
    this.#companyDirectory = companyDirectory
    this.#authorization = authorization
    this.#installationCompany = installationCompany
    this.#firstCompanySetup = firstCompanySetup
    this.#initialCompanyDefaults = initialCompanyDefaults
  }

  async index({ signIn, serialize }: HttpContext) {
    const summaries = await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
      this.#companyDirectory.listEnterableCompanies(actor.userId, trx)
    )
    return serialize(CompanySummaryTransformer.transform(summaries))
  }

  /**
   * Creates an additional company owned by the caller. When the installation has no company yet,
   * first-company bootstrap rules apply so only the sole native user can claim it.
   */
  async store({ signIn, request, response, serialize }: HttpContext) {
    const input = await request.validateUsing(createFirstCompanyValidator)
    const summary = await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      if (await this.#installationCompany.hasNoCompany(trx)) {
        if (!(await this.#firstCompanySetup.isFirstCompanySetupRequired(actor.userId, trx))) {
          throw new CompanySetupUnavailableException()
        }
      } else if (!(await this.#authorization.isOwnerOfAnyCompany(actor.userId, trx))) {
        throw new ForbiddenException('Only company Owners can create another company.')
      }
      const created = await this.#initialCompanyDefaults.createInitialCompany(trx, {
        name: input.name,
        ownerId: actor.userId,
        actorId: actor.userId,
        weekStartsOn: input.weekStartsOn ?? 1,
        timezone: input.timeZone ?? 'Etc/GMT',
        language: input.language ?? capacitylens.defaultLanguage,
      })
      return {
        id: created.companyId,
        name: input.name,
        role: 'owner',
        ...buildAccessGrant('owner', false),
      }
    })
    return response.created(await serialize(CompanySummaryTransformer.transform(summary)))
  }
}
