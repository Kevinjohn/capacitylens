import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { ApplicationService } from '@adonisjs/core/types'
import { NativeAdapter } from '@kevinjohn/adonisjs-masquerade/native'
import admissionConfig from '#config/admission'
import { AdmissionRuleService } from '#services/account_kit/admission_rule_service'
import { nativeAdapter } from '#services/auth/masquerade_authority_service'
import { registerCallbacks } from '#tests/helpers/unit/providers'

test.group('package callbacks provider', () => {
  test('the packages resolve with the callbacks the provider registers', async ({ assert }) => {
    assert.exists(await app.container.make('account_kit.manager'))
    assert.exists(await app.container.make('admission'))
    assert.instanceOf(
      await app.container.make('capacitylens.admission_rules'),
      AdmissionRuleService
    )
    assert.strictEqual(await app.container.make(NativeAdapter), nativeAdapter)
    assert.exists(await app.container.make('password_confirmations.manager'))
  })

  test('the Kit and admission factories build no admission rules, and each callback reaches them', async ({
    assert,
  }) => {
    const calls: unknown[][] = []
    const rules = {
      admissionAuthorize: {
        decide: async (...args: unknown[]) => calls.push(['decide', ...args]) > 0,
        list: async (...args: unknown[]) => calls.push(['list', ...args]) < 0,
      },
      onCredentialsChangedTransaction: async (...args: unknown[]) => {
        calls.push(['credentials', ...args])
      },
    }
    const { factories, made } = await registerCallbacks(rules)

    // The Kit runs its factory, and admission resolves its config, while each builds its own
    // services, which the rules inject.
    const accountKit = (await factories.AccountKitCallbackConfiguration!()) as Record<
      string,
      Function
    >
    const madeByConfig: unknown[] = []
    const configApp = {
      container: {
        make: async (key: unknown) => {
          madeByConfig.push(key)
          return rules
        },
      },
    } as unknown as ApplicationService
    const admission = await admissionConfig.resolver(configApp)
    assert.notInclude(made, 'capacitylens.admission_rules')
    assert.deepEqual(madeByConfig, [])

    const authorize = admission.approval!.authorize as unknown as Record<string, Function>
    assert.isTrue(await authorize.decide('actor', 'subject', 'context'))
    assert.isFalse(await authorize.list('actor', 'context'))
    await accountKit.onCredentialsChangedTransaction('user', 'change', 'trx')
    assert.deepEqual(calls, [
      ['decide', 'actor', 'subject', 'context'],
      ['list', 'actor', 'context'],
      ['credentials', 'user', 'change', 'trx'],
    ])
    assert.deepEqual(madeByConfig, ['capacitylens.admission_rules', 'capacitylens.admission_rules'])
    assert.include(made, 'capacitylens.admission_rules')
  })
})
