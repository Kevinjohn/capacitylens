import { test } from '@japa/runner'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import app from '@adonisjs/core/services/app'
import { fakeAdmission } from '@kevinjohn/adonisjs-account-admission/testing'
import { AdmissionDecisionService } from '#services/admission/admission_decision_service'
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'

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
    // The caller holds admission authority, so every decision reaches the fake.
    const service = new AdmissionDecisionService({ canDecideAdmission: async () => true } as never)
    const failureOf = async (run: () => Promise<unknown>) => {
      try {
        await run()
      } catch (error) {
        return error
      }
      assert.fail('expected a failure')
    }
    const decide = () => service.decide({ actorId: 1, userId: '2', decision: 'approve' })
    const list = () => service.listRequests({ actorId: 1 } as never)

    raised = new InvalidArgumentsException('User not found')
    assert.instanceOf(await failureOf(decide), NotFoundException)
    raised = new InvalidArgumentsException('Invalid admission cursor')
    assert.instanceOf(await failureOf(list), ValidationRefusalException)

    // A fault inside a callback or the config is not a refusal: it reaches the handler as itself.
    raised = new InvalidArgumentsException(
      'admission: approval.authorize.decide must be a function'
    )
    assert.strictEqual(await failureOf(decide), raised)
    assert.strictEqual(await failureOf(list), raised)
  })
})
