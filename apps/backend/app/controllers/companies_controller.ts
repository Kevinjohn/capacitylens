import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import CompanySetupUnavailableException from '#exceptions/company_setup_unavailable_exception'
import MultipleCompaniesException from '#exceptions/multiple_companies_exception'
import { AccountOperationService } from '#services/account_operation_service'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { CompanyDirectoryService } from '#services/company_directory_service'
import { ExampleDataService } from '#services/example_data_service'
import { buildCompanyExport, serializeCompanyExport } from '#services/export/company_export'
import { FirstCompanySetupService } from '#services/first_company_setup_service'
import { InitialCompanyDefaultsService } from '#services/initial_company_defaults_service'
import { OwnershipTransferNotificationService } from '#services/membership/ownership_transfer_notification_service'
import { OwnershipTransferService } from '#services/membership/ownership_transfer_service'
import { PlanningAccessService } from '#services/planning/planning_access_service'
import { projectStateForReader } from '#services/planning/state_projection'
import { StateRepositoryService } from '#services/state_repository_service'
import CompanySummaryTransformer from '#transformers/company_summary_transformer'
import { createExampleDataValidator } from '#validators/example_data'
import { showCompanyExportValidator } from '#validators/export'
import { createFirstCompanyValidator } from '#validators/first_company_setup'
import { transferOwnershipValidator } from '#validators/ownership'

/** Company directory, first-company setup, ownership transfer, example data and portable export. */
@inject()
export default class CompaniesController {
  #currentActor: CurrentActorService
  #companyDirectory: CompanyDirectoryService
  #firstCompanySetup: FirstCompanySetupService
  #initialCompanyDefaults: InitialCompanyDefaultsService
  #ownershipTransfers: OwnershipTransferService
  #accountOperations: AccountOperationService
  #notifications: OwnershipTransferNotificationService
  #authorization: AuthorizationService
  #exampleData: ExampleDataService
  #stateRepository: StateRepositoryService
  #planningAccess: PlanningAccessService

  constructor(
    currentActor: CurrentActorService,
    companyDirectory: CompanyDirectoryService,
    firstCompanySetup: FirstCompanySetupService,
    initialCompanyDefaults: InitialCompanyDefaultsService,
    ownershipTransfers: OwnershipTransferService,
    accountOperations: AccountOperationService,
    notifications: OwnershipTransferNotificationService,
    authorization: AuthorizationService,
    exampleData: ExampleDataService,
    stateRepository: StateRepositoryService,
    planningAccess: PlanningAccessService
  ) {
    this.#currentActor = currentActor
    this.#companyDirectory = companyDirectory
    this.#firstCompanySetup = firstCompanySetup
    this.#initialCompanyDefaults = initialCompanyDefaults
    this.#ownershipTransfers = ownershipTransfers
    this.#accountOperations = accountOperations
    this.#notifications = notifications
    this.#authorization = authorization
    this.#exampleData = exampleData
    this.#stateRepository = stateRepository
    this.#planningAccess = planningAccess
  }

  /** Returns the companies this user may enter, or 409 while the installation has more than one. */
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

  /**
   * Establishes company access only for the sole confirmed, admitted user on an empty
   * installation. The Kit's account transaction serialises competing setups.
   */
  async store({ signIn, request, response, serialize }: HttpContext) {
    const input = await request.validateUsing(createFirstCompanyValidator)
    const result = await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      if (!(await this.#firstCompanySetup.isFirstCompanySetupRequired(actor.userId, trx))) {
        return null
      }
      return this.#initialCompanyDefaults.createInitialCompany(trx, {
        name: input.name,
        ownerId: actor.userId,
        actorId: actor.userId,
        // Name-only callers keep the browser's defaults.
        weekStartsOn: input.weekStartsOn ?? 1,
        timezone: input.timeZone ?? 'Etc/GMT',
      })
    })
    if (!result) throw new CompanySetupUnavailableException()
    return response.created(await serialize({ companyId: result.companyId }))
  }

  /** Transfers company ownership to another member. */
  async transferOwnership({ signIn, request, serialize, logger }: HttpContext) {
    const body = await request.validateUsing(transferOwnershipValidator)
    const command = this.#accountOperations.resolveAccountOperation(
      body.headers['x-account-operation-id'],
      body.headers['idempotency-key']
    )
    const { companyId } = body.params
    const { toUserId } = body
    const confirmationId = body.confirmationId ?? ''
    const { receipt, notification } = await this.#currentActor.withActor(
      signIn,
      ({ actor, trx, kitContext }) =>
        this.#ownershipTransfers.transfer({
          trx,
          actor,
          kitContext,
          companyId,
          toUserId,
          confirmationId,
          command,
        })
    )
    // After commit: mail is never sent from inside the transaction, and never on a replay.
    if (notification) await this.#notifications.notifyTransfer(notification, logger)
    return serialize(receipt)
  }

  /** Seeds example data into a company that has never held planning records. */
  async seedExampleData({ signIn, request, response, logger, serialize }: HttpContext) {
    const { params } = await request.validateUsing(createExampleDataValidator)
    const { companyId } = params
    const added = await this.#currentActor.withActor(signIn, async (context) => {
      const actor = await this.#authorization.assertCompanyPermission(
        companyId,
        'members:manage',
        context
      )
      return this.#exampleData.addExampleData(context.trx, companyId, actor.actorId, logger)
    })
    return response.created(await serialize({ added }))
  }

  /**
   * Serves the company's export document as a download. The server reads the rows, projects them
   * for the effective member's role, includes inactive rows only for `members:manage`, and labels
   * the document `full` only for a reader who may see private names.
   */
  async exportData({ signIn, request, response, serialize }: HttpContext) {
    const { params } = await request.validateUsing(showCompanyExportValidator)
    const { companyId } = params
    const text = await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      const planningAccess = await this.#planningAccess.resolvePlanningAccess(
        { actor, trx },
        companyId
      )
      const rows = await this.#stateRepository.readStateWithClient(
        trx,
        companyId,
        this.#stateRepository.mayReadInactive(planningAccess.role)
      )
      return serializeCompanyExport(
        buildCompanyExport(projectStateForReader(rows, companyId, planningAccess.role), {
          companyId,
          completeness: planningAccess.canSeePrivateNames ? 'full' : 'redacted',
        })
      )
    })
    response.header('Content-Type', 'application/json; charset=utf-8')
    response.header('Content-Disposition', 'attachment; filename="capacitylens-data.json"')
    return response.send(await serialize.withoutWrapping(text))
  }
}
