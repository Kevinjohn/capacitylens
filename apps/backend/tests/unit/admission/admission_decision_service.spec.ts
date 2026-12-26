import { test } from '@japa/runner'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import { errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import { fakeAdmission } from '@kevinjohn/adonisjs-account-admission/testing'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { E_ACCOUNT_KIT_UNVERIFIED_EMAIL } from '@kevinjohn/adonisjs-account-kit/errors'
import { AdmissionDecisionService } from '#services/admission/admission_decision_service'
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

  test('without a search, one Account Admission page of 25 answers as it is', async ({
    assert,
    cleanup,
  }) => {
    const inputs: { status?: string; cursor?: string; limit?: number }[] = []
    // A package page may hold fewer rows than its limit while a cursor still follows.
    const page = {
      items: [{ userId: 10, email: 'stephanie.brown@wayne.example' }],
      nextCursor: 'page-3',
    }
    const fake = await fakeAdmission(app, {
      list: async (input: { status?: string; cursor?: string; limit?: number }) => {
        inputs.push({ status: input.status, cursor: input.cursor, limit: input.limit })
        return page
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

    assert.strictEqual(answered, page)
    assert.deepEqual(inputs, [{ status: 'rejected', cursor: 'page-2', limit: 25 }])
  })

  test('a search keeps matching emails, ignoring case, across package pages until a page of matches', async ({
    assert,
    cleanup,
  }) => {
    const row = (userId: number, email: string) => ({ userId, email })
    const pages: Record<string, { items: ReturnType<typeof row>[]; nextCursor: string | null }> = {
      first: {
        items: [row(1, 'Kara.Danvers@Catco.example'), row(2, 'jean.grey@xavier.example')],
        nextCursor: 'p2',
      },
      // An empty page with a cursor does not end the listing.
      p2: { items: [], nextCursor: 'p3' },
      p3: {
        items: Array.from({ length: 25 }, (_, index) =>
          row(10 + index, `kara${index}@catco.example`)
        ),
        nextCursor: 'p4',
      },
      p4: { items: [row(40, 'kara.zor-el@catco.example')], nextCursor: null },
    }
    const cursors: (string | undefined)[] = []
    const fake = await fakeAdmission(app, {
      list: async (input: { cursor?: string; limit?: number }) => {
        assert.equal(input.limit, 25)
        cursors.push(input.cursor)
        return pages[input.cursor ?? 'first']
      },
    } as never)
    cleanup(() => fake.restore())
    const service = await app.container.make(AdmissionDecisionService)

    const filled = await service.listRequests({ actorId: 1, current, search: 'KARA' })
    assert.deepEqual(cursors, [undefined, 'p2', 'p3'])
    assert.lengthOf(filled.items, 26)
    assert.equal(filled.items[0]?.email, 'Kara.Danvers@Catco.example')
    assert.equal(filled.nextCursor, 'p4')

    cursors.length = 0
    const sparse = await service.listRequests({ actorId: 1, current, search: 'grey' })
    assert.deepEqual(cursors, [undefined, 'p2', 'p3', 'p4'])
    assert.deepEqual(
      sparse.items.map((item) => item.userId),
      [2]
    )
    assert.isNull(sparse.nextCursor)
  })
})
