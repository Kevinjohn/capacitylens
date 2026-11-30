import { test } from '@japa/runner'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import app from '@adonisjs/core/services/app'
import { fakeAdmission } from '@kevinjohn/adonisjs-account-admission/testing'
import {
  E_ACCOUNT_KIT_INVALID_INPUT,
  E_ACCOUNT_KIT_USER_NOT_FOUND,
} from '@kevinjohn/adonisjs-account-kit/errors'
import { AdmissionDecisionService } from '#services/admission/admission_decision_service'

test.group('admission decision service', () => {
  test('only the refusals Account Admission names keep the Kit answers', async ({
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
    const service = new AdmissionDecisionService()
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
    assert.instanceOf(await failureOf(decide), E_ACCOUNT_KIT_USER_NOT_FOUND)
    raised = new InvalidArgumentsException('Invalid admission cursor')
    assert.instanceOf(await failureOf(list), E_ACCOUNT_KIT_INVALID_INPUT)

    // A fault inside a callback or the config is not a refusal: it reaches the handler as itself.
    raised = new InvalidArgumentsException(
      'admission: approval.authorize.decide must be a function'
    )
    assert.strictEqual(await failureOf(decide), raised)
    assert.strictEqual(await failureOf(list), raised)
  })
})
