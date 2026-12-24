import { basename, dirname, resolve } from 'node:path'
import { inject } from '@adonisjs/core'
import type { ApplicationService } from '@adonisjs/core/types'
import db from '@adonisjs/lucid/services/db'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { DevelopmentBootstrapService } from '#services/development_bootstrap_service'
import { seedForCurrentWeek } from '#database/seed_data/seed'
import { InitialCompanyAccessService } from '#services/initial_company_access_service'
import { APP_DATA_WRITE_ORDER, SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import { ProductRowService, type ProductRows } from '#services/product_row_service'
import capacitylens from '#config/capacitylens'
import { InstallationCompanyService } from '#services/installation_company_service'
import User from '#models/user'

/** The disposable development demo installation. */
@inject()
export class DisposableDemoService {
  #developmentBootstrap: DevelopmentBootstrapService
  #initialCompanyAccess: InitialCompanyAccessService
  #installationCompany: InstallationCompanyService
  #productRows: ProductRowService

  constructor(
    developmentBootstrap: DevelopmentBootstrapService,
    initialCompanyAccess: InitialCompanyAccessService,
    installationCompany: InstallationCompanyService,
    productRows: ProductRowService
  ) {
    this.#developmentBootstrap = developmentBootstrap
    this.#initialCompanyAccess = initialCompanyAccess
    this.#installationCompany = installationCompany
    this.#productRows = productRows
  }

  /**
   * Insert the single disposable company graph and its first membership in one transaction. The
   * Kit runner holds the writer lock the membership write relies on.
   */
  async #insertDisposableDemoSeed(ownerId: string) {
    await new TransactionManager(db).run(async (trx) => {
      if (!(await this.#installationCompany.hasNoCompany(trx))) {
        throw new Error('Refusing demo seed: companies already exist')
      }
      if (await trx.from('memberships').first()) {
        throw new Error('Refusing demo seed: memberships already exist')
      }
      const data = seedForCurrentWeek(capacitylens.fixedToday)
      const company = data.companies.find((row) => row.id === 'a-studio')
      if (!company) throw new Error('Disposable demo company is missing')
      const rows: ProductRows = { companies: [company] }
      for (const key of SCOPED_KEYS) {
        rows[key] = data[key].filter((row) => row.companyId === company.id)
      }
      await this.#productRows.insertRows(trx, APP_DATA_WRITE_ORDER, rows)
      await this.#initialCompanyAccess.initializeCompanyAccess(trx, {
        companyId: company.id,
        ownerId,
        actorId: ownerId,
        now: new Date().toISOString(),
      })
    })
  }

  /** The demo commands run only on the per-launch storage `pnpm run dev:demo` creates under tmp/. */
  assertDisposableDemoDatabase(app: ApplicationService) {
    const databasePath = capacitylens.databasePath
    const directory = databasePath ? dirname(resolve(databasePath)) : ''
    if (
      !databasePath ||
      basename(databasePath) !== '.demo.db' ||
      dirname(directory) !== app.tmpPath() ||
      !/^demo-l\d+-/.test(basename(directory))
    ) {
      throw new Error('Refusing demo preparation: the database is not disposable demo storage')
    }
  }

  /** Demo preparation and seeding are restricted to an empty development installation. */
  async assertEmptyDemoInstallation(app: ApplicationService) {
    if (app.inProduction) throw new Error('Disposable demo preparation is forbidden in production')
    if (!(await this.#installationCompany.hasNoCompany())) {
      throw new Error('Refusing demo seed: companies already exist')
    }
    if (await db.from('memberships').first()) {
      throw new Error('Refusing demo seed: memberships already exist')
    }
  }

  async prepareDisposableDemo(app: ApplicationService) {
    await this.assertEmptyDemoInstallation(app)
    await this.#developmentBootstrap.bootstrapDevelopmentCredential()
  }

  async seedDisposableDemo(app: ApplicationService) {
    await this.assertEmptyDemoInstallation(app)
    const owner = await User.findBy('email', 'admin@admin.admin')
    if (!owner) throw new Error('Refusing demo seed: development administrator is missing')
    if (!(await admission.isAdmitted(owner.id))) {
      throw new Error('Refusing demo seed: development administrator is not admitted')
    }
    await this.#insertDisposableDemoSeed(owner.id)
  }
}
