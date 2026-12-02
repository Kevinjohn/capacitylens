import { test } from '@japa/runner'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import { errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import { fakeAdmission } from '@kevinjohn/adonisjs-account-admission/testing'
import { AdmissionDecisionService } from '#services/admission/admission_decision_service'
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'

const current = { userId: 1 } as never

test.group('admission decision service', () => {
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
    const list = () => service.listRequests({ actorId: 1, current, limit: 100 })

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
    await service.listRequests({ actorId: 1, current, limit: 100 })

    for (const input of inputs) {
      assert.equal(input.actorId, 1)
      assert.equal(input.credential, 'live')
      assert.isFunction(input.current)
    }
    assert.lengthOf(inputs, 2)
  })
})
