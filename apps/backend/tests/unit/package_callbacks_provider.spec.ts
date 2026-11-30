import { test } from '@japa/runner'
import { configProvider } from '@adonisjs/core'
import app from '@adonisjs/core/services/app'
import type { MasqueradeConfig } from '@kevinjohn/adonisjs-masquerade/types'
import type { ResolvedPasswordConfirmationsConfig } from '@kevinjohn/adonisjs-confirm-action-with-password/types'
import type { ApplicationService } from '@adonisjs/core/types'
import { NativeAdapter } from '@kevinjohn/adonisjs-masquerade/native'
import admissionConfig from '#config/admission'
import { AdmissionRuleService } from '#services/account_kit/admission_rule_service'
import {
  MasqueradeAuthorityService,
  nativeAdapter,
} from '#services/auth/masquerade_authority_service'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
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

  test('the provider registers only the Masquerade native adapter with the package', async ({
    assert,
  }) => {
    const { factories } = await registerCallbacks({})
    assert.deepEqual(Object.keys(factories).sort(), [
      'AccountKitCallbackConfiguration',
      'MasqueradeCallbackRegistration',
    ])
    assert.deepEqual(await factories.MasqueradeCallbackRegistration!(), { native: nativeAdapter })
  })

  test('the Masquerade and confirmation configs reach the product rules when the packages ask', async ({
    assert,
    cleanup,
  }) => {
    const authority = await app.container.make('capacitylens.masquerade_authority')
    assert.instanceOf(authority, MasqueradeAuthorityService)
    assert.strictEqual(await app.container.make('capacitylens.masquerade_authority'), authority)
    const rules = await app.container.make('capacitylens.password_confirmation_rules')
    assert.instanceOf(rules, PasswordConfirmationService)

    const calls: unknown[][] = []
    const permissions = authority.masqueradePermissions
    const original = { ...permissions }
    const originalAuthorize = rules.authorizePasswordConfirmation
    cleanup(() => {
      Object.assign(permissions, original)
      rules.authorizePasswordConfirmation = originalAuthorize
    })
    Object.assign(permissions, {
      canMasquerade: async (input: unknown) => calls.push(['canMasquerade', input]) > 0,
      canUseRequest: async (input: unknown) => calls.push(['canUseRequest', input]) < 0,
    })
    rules.authorizePasswordConfirmation = async (...args) => calls.push(['authorize', ...args]) > 0

    const masquerade = await configProvider.resolve<MasqueradeConfig<unknown, unknown>>(
      app,
      app.config.get('masquerade')
    )
    const confirmations =
      app.config.get<ResolvedPasswordConfirmationsConfig>('password_confirmations')
    assert.isUndefined(masquerade!.permissions!.canEdit)
    assert.isTrue(await masquerade!.permissions!.canMasquerade('masquerade input' as never))
    assert.isFalse(await masquerade!.permissions!.canUseRequest!('request input' as never))
    assert.isTrue(await confirmations.authorize!('context' as never, 'request' as never))
    assert.deepEqual(calls, [
      ['canMasquerade', 'masquerade input'],
      ['canUseRequest', 'request input'],
      ['authorize', 'context', 'request'],
    ])
  })
})
