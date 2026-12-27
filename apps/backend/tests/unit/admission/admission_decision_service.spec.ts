import { test } from '@japa/runner'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import { errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import { fakeAdmission } from '@kevinjohn/adonisjs-account-admission/testing'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { E_ACCOUNT_KIT_UNVERIFIED_EMAIL } from '@kevinjohn/adonisjs-account-kit/errors'
import {
  ADMISSION_PAGE_READS,
  AdmissionDecisionService,
} from '#services/admission/admission_decision_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'

const current = { userId: 1 } as never

test.group('admission decision service', (group) => {
  group.each.setup(() => {
    class SingleCompanyProbe extends InstallationCompanyService {
      override async hasMultipleCompanies() {
        return false
      }
    }
    app.container.swap(InstallationCompanyService, () => new SingleCompanyProbe())
    return () => {
      app.container.restore(InstallationCompanyService)
    }
  })
  test('only the refusals Account Admission names become product refusals', async ({
    assert,
    cleanup,
  }) => {
    let raised: Error = new Error('unset')
    const fake = await fakeAdmission(app, {
      approve: async () => {
        throw raised
      },
      list: async () => {
        throw raised
      },
    } as never)
    cleanup(() => fake.restore())
    const service = await app.container.make(AdmissionDecisionService)
    const failureOf = async (run: () => Promise<unknown>) => {
      try {
        await run()
      } catch (error) {
        return error
      }
      assert.fail('expected a failure')
    }
    const decide = () =>
      service.decide({ actorId: 1, current, userId: '2', decision: 'approve', logger })
    const list = () => service.listRequests({ actorId: 1, current })

    raised = new admissionErrors.E_ADMISSION_USER_NOT_FOUND()
    assert.instanceOf(await failureOf(decide), NotFoundException)
    raised = new admissionErrors.E_ADMISSION_UNKNOWN_ACTOR()
    assert.instanceOf(await failureOf(decide), ValidationRefusalException)
    raised = new admissionErrors.E_ADMISSION_INVALID_LIST_QUERY()
    assert.instanceOf(await failureOf(list), ValidationRefusalException)

    // A fault inside a callback or the config is not a refusal: it reaches the handler as itself.
    raised = new InvalidArgumentsException(
      'admission: approval.authorize.decide must be a function'
    )
    assert.strictEqual(await failureOf(decide), raised)
    assert.strictEqual(await failureOf(list), raised)
  })

  test('decisions and the queue recheck the live sign-in inside Account Admission', async ({
    assert,
    cleanup,
  }) => {
    const inputs: Record<string, unknown>[] = []
    const fake = await fakeAdmission(app, {
      reject: async (input: Record<string, unknown>) => {
        inputs.push(input)
        return { userId: '2', approval: null }
      },
      list: async (input: Record<string, unknown>) => {
        inputs.push(input)
        return { items: [], nextCursor: null }
      },
    } as never)
    cleanup(() => fake.restore())
    const service = await app.container.make(AdmissionDecisionService)

    await service.decide({ actorId: 1, current, userId: '2', decision: 'reject', logger })
    await service.listRequests({ actorId: 1, current })

    for (const input of inputs) {
      assert.equal(input.actorId, 1)
      assert.equal(input.credential, 'live')
      assert.isFunction(input.current)
    }
    assert.lengthOf(inputs, 2)

    // The live recheck also refuses an account whose address is no longer confirmed.
    let active = true
    Object.defineProperty(accountKit, 'authentication', {
      configurable: true,
      value: { currentInTransaction: async () => ({ id: 1, active }) },
    })
    cleanup(() => {
      Reflect.deleteProperty(accountKit, 'authentication')
    })
    const live = inputs[0].current as (context: { trx: unknown }) => Promise<unknown>
    assert.equal(await live({ trx: {} }), 1)
    active = false
    await assert.rejects(() => live({ trx: {} }), E_ACCOUNT_KIT_UNVERIFIED_EMAIL)
  })

  test('a short package page is filled from the next one, up to 25 rows', async ({
    assert,
    cleanup,
  }) => {
    const inputs: { status?: string; cursor?: string; limit?: number }[] = []
    const row = (userId: number) => ({ userId, email: `person${userId}@wayne.example` })
    const fake = await fakeAdmission(app, {
      list: async (input: { status?: string; cursor?: string; limit?: number }) => {
        inputs.push({ status: input.status, cursor: input.cursor, limit: input.limit })
        return input.cursor === 'page-2'
          ? { items: [row(10)], nextCursor: 'page-3' }
          : { items: Array.from({ length: 24 }, (_, index) => row(11 + index)), nextCursor: 'more' }
      },
    } as never)
    cleanup(() => fake.restore())
    const service = await app.container.make(AdmissionDecisionService)

    const answered = await service.listRequests({
      actorId: 1,
      current,
      status: 'rejected',
      cursor: 'page-2',
    })

    assert.lengthOf(answered.items, 25)
    assert.equal(answered.nextCursor, 'more')
    assert.deepEqual(inputs, [
      { status: 'rejected', cursor: 'page-2', limit: 25 },
      { status: 'rejected', cursor: 'page-3', limit: 24 },
    ])
  })

  test('a search reads only the rows it has room for, and stops at the read cap', async ({
    assert,
    cleanup,
  }) => {
    // Sixty people, every third one a match; the cursor is the index of the next row.
    const people = Array.from({ length: 60 }, (_, index) => ({
      userId: index,
      email: index % 3 === 0 ? `Kara${index}@catco.example` : `jean${index}@xavier.example`,
    }))
    let reads = 0
    const fake = await fakeAdmission(app, {
      list: async ({ cursor = '0', limit = 25 }: { cursor?: string; limit?: number }) => {
        reads++
        const end = Number(cursor) + limit
        return {
          items: people.slice(Number(cursor), end),
          nextCursor: end < people.length ? String(end) : null,
        }
      },
    } as never)
    cleanup(() => fake.restore())
    const service = await app.container.make(AdmissionDecisionService)
    const readAll = async (search: string) => {
      const pages: unknown[][] = []
      let cursor: string | undefined
      do {
        reads = 0
        const page = await service.listRequests({ actorId: 1, current, search, cursor })
        assert.isAtMost(reads, ADMISSION_PAGE_READS)
        assert.isAtMost(page.items.length, 25)
        pages.push(page.items.map((item) => item.userId))
        cursor = page.nextCursor ?? undefined
      } while (cursor)
      return pages
    }

    // Following the cursors returns every match once.
    const matches = await readAll('KARA')
    assert.deepEqual(
      matches.flat(),
      people.filter(({ email }) => email.startsWith('Kara')).map(({ userId }) => userId)
    )

    // Without a match, the read cap ends the page early and the cursor continues it.
    people.push(
      ...Array.from({ length: 25 * ADMISSION_PAGE_READS }, (_, index) => ({
        userId: 60 + index,
        email: `jean${60 + index}@xavier.example`,
      }))
    )
    assert.deepEqual(await readAll('bruce'), [[], []])
  })
})
