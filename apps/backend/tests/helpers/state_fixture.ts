import db from '@adonisjs/lucid/services/db'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import { seed } from '@capacitylens/shared/data/seed'
import type { AppData } from '@capacitylens/shared/types/entities'
import access from '#config/access_control'
import { insertProductRows } from '#tests/helpers/product_rows'
import { productModels } from '#services/models/product_models'
import { StateRepositoryService } from '#services/state_repository_service'

const stateRepository = new StateRepositoryService()

/** Reads one company fixture or combines explicit company reads of every stored company. */
export async function readState(
  companyId?: string,
  includeInactive = companyId === undefined
): Promise<AppData> {
  const client = db.connection()
  if (companyId !== undefined)
    return stateRepository.readStateWithClient(client, companyId, includeInactive)
  const companies = await client.from('companies').select('id')
  const slices: AppData[] = []
  for (const company of companies) {
    slices.push(
      await stateRepository.readStateWithClient(client, String(company.id), includeInactive)
    )
  }
  return {
    companies: slices.flatMap((slice) => slice.companies),
    clients: slices.flatMap((slice) => slice.clients),
    disciplines: slices.flatMap((slice) => slice.disciplines),
    projects: slices.flatMap((slice) => slice.projects),
    phases: slices.flatMap((slice) => slice.phases),
    resources: slices.flatMap((slice) => slice.resources),
    activities: slices.flatMap((slice) => slice.activities),
    allocations: slices.flatMap((slice) => slice.allocations),
    timeOff: slices.flatMap((slice) => slice.timeOff),
    closures: slices.flatMap((slice) => slice.closures),
  }
}

/** Empties every product table, then optionally inserts the fixture seed or its first company. */
export async function resetState(seedRequested: boolean | 'single') {
  // The Kit runner holds the writer lock the package's membership removal relies on.
  await new TransactionManager(db).run(async (trx) => {
    await trx.from('audit_entries').delete()
    // Memberships restrict company deletion, so the package removes them first.
    for (const company of await trx.from('companies').select('id')) {
      await access.memberships.removeAllForScope({ scopeId: String(company.id), trx })
    }
    for (const table of Object.values(productModels)
      .map((model) => model.table)
      .reverse())
      await trx.from(table).delete()
    if (!seedRequested) return
    const seeded = seed()
    const firstCompanyId = seeded.companies[0]?.id
    const data =
      seedRequested === 'single' && firstCompanyId
        ? {
            ...seeded,
            companies: seeded.companies.filter((row) => row.id === firstCompanyId),
            clients: filterCompanyRows(seeded.clients, firstCompanyId),
            disciplines: filterCompanyRows(seeded.disciplines, firstCompanyId),
            projects: filterCompanyRows(seeded.projects, firstCompanyId),
            phases: filterCompanyRows(seeded.phases, firstCompanyId),
            resources: filterCompanyRows(seeded.resources, firstCompanyId),
            activities: filterCompanyRows(seeded.activities, firstCompanyId),
            allocations: filterCompanyRows(seeded.allocations, firstCompanyId),
            timeOff: filterCompanyRows(seeded.timeOff, firstCompanyId),
            closures: filterCompanyRows(seeded.closures, firstCompanyId),
          }
        : seeded
    for (const key of Object.keys(productModels) as (keyof typeof productModels)[]) {
      await insertProductRows(key, data[key], trx)
    }
  })
}

function filterCompanyRows<T extends { companyId: string }>(rows: T[], companyId: string): T[] {
  return rows.filter((row) => row.companyId === companyId)
}

export const replaceWithSeed = () => resetState(true)
