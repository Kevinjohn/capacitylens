import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import { parseUserName } from '@capacitylens/shared/lib/strings'
import { AdmissionRuleService } from '#services/account_kit/admission_rule_service'
import { isAccountEmail, normalizeAccountEmail } from '@capacitylens/shared/account/validation'
import access from '#config/access_control'
import capacitylens from '#config/capacitylens'
import { OperatorDatabase } from '@kevinjohn/adonisjs-sqlite-backup'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { InitialCompanyDefaultsService } from '#services/initial_company_defaults_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import User from '#models/user'

/** Operator initialisation of the first company on an empty stopped installation. */
@inject()
export class CompanyInitializationService {
  #admissionRules: AdmissionRuleService
  #schemaIntegrity: SchemaIntegrityService
  #initialCompanyDefaults: InitialCompanyDefaultsService
  #installationCompany: InstallationCompanyService

  constructor(
    admissionRules: AdmissionRuleService,
    schemaIntegrity: SchemaIntegrityService,
    initialCompanyDefaults: InitialCompanyDefaultsService,
    installationCompany: InstallationCompanyService
  ) {
    this.#admissionRules = admissionRules
    this.#schemaIntegrity = schemaIntegrity
    this.#initialCompanyDefaults = initialCompanyDefaults
    this.#installationCompany = installationCompany
  }

  /** Establish the first company role for an existing native identity without changing admission. */
  async initialize(input: { email: string; companyName: string; confirmServerStopped: boolean }) {
    const operator = new OperatorDatabase(db)
    operator.databasePath(input.confirmServerStopped)
    const email = normalizeAccountEmail(input.email)
    const name = parseUserName(input.companyName)
    if (!isAccountEmail(email) || name === null) {
      throw new Error('Refusing invalid email or company name')
    }
    return operator.run(async () => {
      await this.#schemaIntegrity.assertSchemaIntegrity()
      // The Kit runner holds the writer lock its package writes rely on.
      return new TransactionManager(db).run(async (trx) => {
        if (
          !(await this.#installationCompany.hasNoCompany(trx)) ||
          (await trx.from(access.config.membershipsTable).first())
        ) {
          throw new Error(
            'Refusing company initialization: installation already has company access'
          )
        }
        const user = await User.query({ client: trx })
          .where('email', email)
          .select('id', 'email', 'password', 'unverified_email')
          .first()
        if (!user) {
          throw new Error('Refusing company initialization: an existing identity is required')
        }
        if (typeof user.password !== 'string' || !user.password) {
          throw new Error('Refusing company initialization: identity has no enabled sign-in method')
        }
        // Account Kit treats an address as confirmed unless it is still awaiting its own proof.
        if (user.unverifiedEmail === user.email) {
          throw new Error('Refusing company initialization: identity has not confirmed its email')
        }
        if (!(await this.#admissionRules.isAdmitted(String(user.id), trx))) {
          throw new Error('Refusing company initialization: identity is not admitted')
        }
        return this.#initialCompanyDefaults.createInitialCompany(trx, {
          name,
          ownerId: String(user.id),
          actorId: null,
          language: capacitylens.defaultLanguage,
        })
      })
    })
  }
}
