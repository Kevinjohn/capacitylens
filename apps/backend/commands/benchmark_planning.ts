import { randomBytes, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { relative, resolve } from 'node:path'
import { inject } from '@adonisjs/core'
import { flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import db from '@adonisjs/lucid/services/db'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { LucidModel } from '@adonisjs/lucid/types/model'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import type { ResolvedContext } from '@kevinjohn/adonisjs-masquerade'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import type {
  AuthenticationGuard,
  CurrentAccountInput,
} from '@kevinjohn/adonisjs-account-kit/types'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import type { AppData, AppDataKey, ISODate } from '@capacitylens/shared/types/entities'
import { addDaysISO, formatISODate, getWeekday } from '@capacitylens/shared/lib/dateMath'
import OperatorCommand from '#commands/_operator_command'
import {
  benchmarkScales,
  buildBenchmarkCompany,
  cycle,
  isUnavailable,
  type BenchmarkCompany,
  type BenchmarkScaleName,
} from '#commands/_planning_benchmark_rows'
import { TimedStateRepositoryService } from '#services/planning/timed_state_repository_service'
import capacitylens from '#config/capacitylens'
import User from '#models/user'
import {
  CurrentActorService,
  type CurrentActor,
  type RequestSignIn,
} from '#services/auth/current_actor_service'
import { InitialCompanyAccessService } from '#services/initial_company_access_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import { productModels } from '#services/models/product_models'
import { rowAttributes } from '#services/models/row_attributes'
import { buildProjectionChanges } from '#services/planning/mutation_changes'
import { PlanningService } from '#services/planning_service'
import { StateRepositoryService } from '#services/state_repository_service'
import { projectStateForReader } from '#services/planning/state_projection'

/** Time spent reading and copying the company rows a call works on, summed over the call. */
interface Phases {
  readState: number
  clone: number
}

interface Sample extends Phases {
  /** The service call alone, inside the transaction. */
  service: number
  /** The whole `withActor` transaction: session checks, the service call and the commit. */
  transaction: number
}

/** The value below which `share` of the sorted samples fall, by nearest rank. */
function percentile(sorted: number[], share: number) {
  return cycle(sorted, Math.max(0, Math.ceil(share * sorted.length) - 1))
}

function summarize(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right)
  return { p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), max: percentile(sorted, 1) }
}

const milliseconds = (value: number) => value.toFixed(1)
const pickAny = <T>(values: readonly T[]) =>
  cycle(values, Math.floor(Math.random() * values.length))

/** Holds a command sign-in only in memory; the benchmark revokes it when measurements finish. */
const commandGuard: AuthenticationGuard<CurrentAccountInput> = {
  strategy: 'session',
  name: 'web',
  establish: async (userId, revision, sessionHandle) => ({ userId, revision, sessionHandle }),
  terminate: async () => {},
}

/**
 * Seeds one fictional company at a named scale into an empty scratch database, then times planning
 * reads and allocation mutations through the services the planning routes call. It never runs in a
 * test suite or a gate.
 */
export default class BenchmarkPlanning extends OperatorCommand {
  static commandName = 'benchmark:planning'
  static description = 'Time planning reads and mutations at agency scale on a scratch database'
  static options: CommandOptions = { startApp: true }

  @flags.string({ description: 'Agency size: small, medium or large', required: true })
  declare scale: string

  @flags.number({ description: 'Measured calls per operation', default: 50 })
  declare iterations: number

  @flags.number({ description: 'Unmeasured calls per operation before measuring', default: 5 })
  declare warmup: number

  @inject()
  async run(
    installationCompany: InstallationCompanyService,
    initialCompanyAccess: InitialCompanyAccessService,
    currentActor: CurrentActorService
  ) {
    if (!Object.hasOwn(benchmarkScales, this.scale)) {
      throw new Error('The scale must be small, medium or large.')
    }
    const scale = this.scale as BenchmarkScaleName
    this.#assertScratchDatabase()
    // A file that already holds tables is refused before migrating, so it is never changed.
    const existing = await db
      .from('sqlite_master')
      .where('type', 'table')
      .whereNot('name', 'like', 'sqlite_%')
      .count('* as total')
    if (Number(existing[0]?.total) > 0) {
      throw new Error('Refusing the benchmark: CAPACITYLENS_DB must name a new, empty database.')
    }
    const migration = await this.kernel.exec('migration:run', ['--force', '--no-schema-generate'])
    if (migration.exitCode) throw new Error('The scratch database could not be migrated.')
    if (!(await installationCompany.hasNoCompany()) || (await User.query().first())) {
      throw new Error('Refusing the benchmark: the scratch database is not empty.')
    }

    const seedStarted = performance.now()
    const company = buildBenchmarkCompany(scale, formatISODate(new Date()))
    const { signIn, credential } = await this.#seed(company, initialCompanyAccess)

    try {
      this.logger.info(
        `Seeded ${scale} in ${milliseconds((performance.now() - seedStarted) / 1000)} s: ${this.#describeRows(company.data)}`
      )
      // Resolve before the timed repository is swapped in, so setup and sign-in stay untimed.
      const repository = await this.app.container.make(StateRepositoryService)
      const phases: Phases = { readState: 0, clone: 0 }
      this.app.container.swap(StateRepositoryService, () => new TimedStateRepositoryService(phases))
      const original = globalThis.structuredClone
      globalThis.structuredClone = ((...input: Parameters<typeof structuredClone>) => {
        const started = performance.now()
        try {
          return original(...input)
        } finally {
          phases.clone += performance.now() - started
        }
      }) as typeof structuredClone
      try {
        const planning = await this.app.container.make(PlanningService)
        await this.#measureAll(company, planning, currentActor, signIn, phases)
        await this.#measureComponents(company, repository)
      } finally {
        globalThis.structuredClone = original
        this.app.container.restore(StateRepositoryService)
      }
    } finally {
      await accountKit.authentication.revokeCredential(commandGuard, credential, credential)
    }
  }

  /** Only a database file under the system's temporary directory may be filled. */
  #assertScratchDatabase() {
    if (this.app.inProduction) throw new Error('The planning benchmark never runs in production.')
    const path = capacitylens.databasePath
    const inside = path ? relative(resolve(tmpdir()), resolve(path)) : ''
    if (!path || inside === '' || inside.startsWith('..')) {
      throw new Error(`Set CAPACITYLENS_DB to a new database file under ${tmpdir()}.`)
    }
  }

  /** Creates an Owner through Account Kit, then stores the company and signs in outside timing. */
  async #seed(company: BenchmarkCompany, initialCompanyAccess: InitialCompanyAccessService) {
    const email = 'perry.white@dailyplanet.example'
    const password = randomBytes(24).toString('base64url')
    const { url } = await accountKit.operator.invite({ email, role: 'viewer', deliver: 'print' })
    const token = url && new URLSearchParams(new URL(url).hash.slice(1)).get('token')
    if (!token) {
      throw new Error('The planning benchmark could not create an Account Kit invitation.')
    }
    const user = await accountKit.invitations.accept({
      token,
      password,
      registrationData: { name: 'Perry White' },
    })
    await admission.operator.approve({ email })
    // The Kit runner holds the writer lock the membership write relies on.
    await new TransactionManager(db).run(async (trx) => {
      for (const key of Object.keys(productModels) as AppDataKey[]) {
        const Model: LucidModel = productModels[key]
        const rows: readonly object[] = company.data[key]
        await Model.createMany(
          rows.map((row) => rowAttributes(Model, row)),
          { client: trx }
        )
      }
      await initialCompanyAccess.initializeCompanyAccess(trx, {
        companyId: company.companyId,
        ownerId: String(user.id),
        actorId: String(user.id),
        now: new Date().toISOString(),
      })
    })
    const { credential } = await accountKit.authentication.login(
      { email, password, clientKey: 'benchmark:planning', sessionLabel: 'Planning benchmark' },
      commandGuard
    )
    // The benchmark's in-memory request adapter uses the real credential made by Account Kit.
    const context: ResolvedContext = {
      namespace: 'capacitylens',
      actorId: String(user.id),
      actorIncarnation: '',
      effectiveId: String(user.id),
      effectiveIncarnation: '',
      contextToken: '',
      isMasquerading: false,
    }
    const signIn: RequestSignIn = {
      session: {
        current: async () => credential,
        forRequest: () => {
          throw new Error('The benchmark does not create HTTP request guards.')
        },
      },
      effective: {
        authenticationAttempted: true,
        authenticate: async () => {
          throw new Error('The benchmark does not authenticate HTTP request guards.')
        },
        context,
      },
    }
    return { signIn, credential }
  }

  #describeRows(data: AppData) {
    return (Object.keys(productModels) as AppDataKey[])
      .map((key) => `${key} ${data[key].length}`)
      .join(', ')
  }

  async #measureAll(
    company: BenchmarkCompany,
    planning: PlanningService,
    currentActor: CurrentActorService,
    signIn: RequestSignIn,
    phases: Phases
  ) {
    const historyId = randomUUID()
    const companyId = company.companyId
    const call = async <T>(
      work: (actor: CurrentActor, trx: TransactionClientContract) => Promise<T>
    ) => {
      phases.readState = 0
      phases.clone = 0
      let service = 0
      const started = performance.now()
      const result = await currentActor.withActor(signIn, async ({ actor, trx }) => {
        const begun = performance.now()
        try {
          return await work(actor, trx)
        } finally {
          service = performance.now() - begun
        }
      })
      const sample: Sample = {
        service,
        transaction: performance.now() - started,
        readState: phases.readState,
        clone: phases.clone,
      }
      return { result, sample }
    }
    const repeat = async (operation: () => Promise<Sample>) => {
      for (let index = 0; index < this.warmup; index++) await operation()
      const samples: Sample[] = []
      for (let index = 0; index < this.iterations; index++) samples.push(await operation())
      return samples
    }

    let revision = 0
    let bytes = 0
    const fullRead = await repeat(async () => {
      const { result, sample } = await call((actor, trx) =>
        planning.readPlanning({ actor, trx }, companyId, { sessionId: actor.sessionId, historyId })
      )
      revision = result.revision
      bytes = JSON.stringify(result).length
      return sample
    })
    const unchangedRead = await repeat(async () => {
      const { sample } = await call((actor, trx) =>
        planning.readPlanning({ actor, trx }, companyId, {
          sessionId: actor.sessionId,
          historyId,
          ifRevision: revision,
        })
      )
      return sample
    })

    const hours = new Map(company.data.allocations.map((row) => [row.id, row.hoursPerDay]))
    const ids = [...hours.keys()]
    const update = await repeat(async () => {
      const id = pickAny(ids)
      const hoursPerDay = hours.get(id) === 6 ? 5 : 6
      const { result, sample } = await call((actor, trx) =>
        planning.mutatePlanning({
          trx,
          actor,
          companyId,
          input: {
            mutationId: randomUUID(),
            baseRevision: revision,
            historyId,
            intent: { operation: 'allocation.update', id, changes: { hoursPerDay } },
          },
        })
      )
      hours.set(id, hoursPerDay)
      revision = result.revision
      return sample
    })

    const people = company.data.resources
    const activities = company.data.activities.filter((row) => row.kind === 'project')
    const create = await repeat(async () => {
      const resource = pickAny(people)
      const startDate = this.#pickStart(company, resource.id)
      const endDate = addDaysISO(startDate, Math.floor(Math.random() * (6 - getWeekday(startDate))))
      const activity = pickAny(activities)
      const { result, sample } = await call((actor, trx) =>
        planning.mutatePlanning({
          trx,
          actor,
          companyId,
          input: {
            mutationId: randomUUID(),
            baseRevision: revision,
            historyId,
            intent: {
              operation: 'allocation.create',
              allocation: {
                id: randomUUID(),
                resourceId: resource.id,
                activityId: activity.id,
                startDate,
                endDate,
                hoursPerDay: 4,
                status: 'confirmed',
              },
            },
          },
        })
      )
      revision = result.revision
      return sample
    })

    const rows: Array<[string, Sample[]]> = [
      ['readPlanning (full)', fullRead],
      ['readPlanning (unchanged ifRevision)', unchangedRead],
      ['mutatePlanning allocation.update', update],
      ['mutatePlanning allocation.create', create],
    ]
    const lines = [
      `${this.scale}: ${this.iterations} measured calls each after ${this.warmup} warm-up calls; full read reply ${Math.round(bytes / 1024)} KiB of JSON`,
      '',
      '| Operation | Service p50 | p95 | max | Transaction p50 | p95 | max |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...rows.map(([label, samples]) => {
        const service = summarize(samples.map((sample) => sample.service))
        const transaction = summarize(samples.map((sample) => sample.transaction))
        return `| ${label} | ${[service.p50, service.p95, service.max, transaction.p50, transaction.p95, transaction.max].map(milliseconds).join(' | ')} |`
      }),
      '',
      'Where the service time goes (p50 of each part, ms):',
      '',
      '| Operation | company read | structuredClone | rest |',
      '| --- | ---: | ---: | ---: |',
      ...rows.map(([label, samples]) => {
        const part = (pick: (sample: Sample) => number) =>
          milliseconds(summarize(samples.map(pick)).p50)
        return `| ${label} | ${part((sample) => sample.readState)} | ${part((sample) => sample.clone)} | ${part((sample) => sample.service - sample.readState - sample.clone)} |`
      }),
    ]
    this.logger.log(lines.join('\n'))
  }

  /** A weekday near this week on which the person is neither away nor the company closed. */
  #pickStart(company: BenchmarkCompany, resourceId: string): ISODate {
    for (;;) {
      const week = Math.floor(Math.random() * 12) - 4
      const date = addDaysISO(company.thisWeek, week * 7 + Math.floor(Math.random() * 5))
      if (!isUnavailable(company.unavailable, resourceId, date)) return date
    }
  }

  /**
   * Times, outside any measured call, the parts of `readStateWithClient` and the commit's
   * projection work on the stored rows: the SQL alone, the models unserialised, and the two
   * projections and their diff. A read in a transaction reports the read and the whole
   * transaction, whose difference is the commit.
   */
  async #measureComponents(company: BenchmarkCompany, repository: StateRepositoryService) {
    const companyId = company.companyId
    const time = async (work: () => Promise<number> | number) => {
      const totals: number[] = []
      const parts: number[] = []
      for (let index = 0; index < this.warmup + 10; index++) {
        const started = performance.now()
        const part = await work()
        if (index < this.warmup) continue
        totals.push(performance.now() - started)
        parts.push(part)
      }
      return `${milliseconds(summarize(parts).p50)} | ${milliseconds(summarize(totals).p50)}`
    }
    const inTransaction = (read: (trx: TransactionClientContract) => Promise<unknown>) => () =>
      db.transaction(async (trx) => {
        const started = performance.now()
        await read(trx)
        return performance.now() - started
      })
    const state = await repository.readStateWithClient(db.connection(), companyId, true)
    const working = structuredClone(state)
    const sql = await time(
      inTransaction((trx) =>
        Promise.all(
          Object.values(productModels)
            .map((model) => model.table)
            .map((table) =>
              trx.from(table).where(table === 'companies' ? 'id' : 'company_id', companyId)
            )
        )
      )
    )
    const models = await time(
      inTransaction((trx) =>
        Promise.all(
          (Object.keys(productModels) as AppDataKey[]).map((key) => {
            const query = (productModels[key] as LucidModel).query({ client: trx })
            return key === 'companies'
              ? query.where('id', companyId)
              : query.withScopes((scopes) =>
                  (scopes as unknown as { forCompany(id: string): void }).forCompany(companyId)
                )
          })
        )
      )
    )
    const read = await time(
      inTransaction((trx) => repository.readStateWithClient(trx, companyId, true))
    )
    const projection = await time(() => {
      const started = performance.now()
      buildProjectionChanges(
        projectStateForReader(buildActiveData(state), companyId, 'owner'),
        projectStateForReader(buildActiveData(working), companyId, 'owner')
      )
      return performance.now() - started
    })
    this.logger.log(
      [
        '',
        'Parts measured alone (p50, ms):',
        '',
        '| Part | Work | Total, with any transaction |',
        '| --- | ---: | ---: |',
        `| readStateWithClient | ${read} |`,
        `| the same rows as model instances, not serialised | ${models} |`,
        `| the same rows as plain SQL selects, no models | ${sql} |`,
        `| commit projection: two projectStateForReader calls and buildProjectionChanges | ${projection} |`,
      ].join('\n')
    )
  }

  protected buildFailureMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Planning benchmark failed'
  }
}
