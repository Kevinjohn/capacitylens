import type { ApplicationService } from '@adonisjs/core/types'
import { AccountKitCallbackConfiguration } from '@kevinjohn/adonisjs-account-kit'
import { MasqueradeCallbackRegistration } from '@kevinjohn/adonisjs-masquerade'
import { PasswordConfirmationAuthorization } from '@kevinjohn/adonisjs-confirm-action-with-password'
import type { AdmissionRuleService } from '#services/account_kit/admission_rule_service'

declare module '@adonisjs/core/types' {
  interface ContainerBindings {
    'capacitylens.admission_rules': AdmissionRuleService
  }
}

/**
 * Supplies the product callbacks that Account Kit, Masquerade and Password Confirmations call, so
 * their config files hold plain options only. Runs in `boot()`, before the Masquerade provider
 * resolves its callbacks. `config/admission.ts` reaches the product's admission rules through the
 * `capacitylens.admission_rules` binding registered here.
 *
 * The Kit runs the Account Kit factory while it is still building `AccountKit`. A service that
 * takes the Kit or `AccountAdmission` through its constructor is therefore resolved when its
 * callback runs, never in a factory body: built there, the two would wait on each other and the
 * container would never settle.
 *
 * The Masquerade and Password Confirmations factories do build services that reach
 * `AccountAdmission`. That is safe, because the Kit never resolves either package while building.
 * It does mean the Masquerade provider's `boot()` builds the Kit's services in every environment.
 */
export default class PackageCallbacksProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.bind('capacitylens.admission_rules', async (resolver) => {
      const { AdmissionRuleService } = await import('#services/account_kit/admission_rule_service')
      return resolver.make(AdmissionRuleService)
    })
  }

  async boot() {
    const container = this.app.container
    const accountKitCallbacks = await container.make(AccountKitCallbackConfiguration)
    const masqueradeCallbacks = await container.make(MasqueradeCallbackRegistration)
    const passwordConfirmationAuthorization = await container.make(
      PasswordConfirmationAuthorization
    )
    const admissionRules = () => container.make('capacitylens.admission_rules')

    accountKitCallbacks.register(async () => {
      const { accessControlKitCallbacks } =
        await import('@kevinjohn/adonisjs-access-control/account-kit')
      const { withAdmissionCleanup, withInvitationEvidence } =
        await import('@kevinjohn/adonisjs-account-admission')
      const { MembershipEffectService } =
        await import('#services/account_kit/membership_effect_service')
      const { AccountUserService, users } =
        await import('#services/account_kit/account_user_service')
      const membershipEffects = await container.make(MembershipEffectService)
      const accountUsers = await container.make(AccountUserService)
      // Access Control decides who may invite, creates the invited membership and removes memberships
      // when an account is deleted; the product adds its audit and planning-revision records.
      const memberships = accessControlKitCallbacks({
        onInvitationAccepted: (user, invitation, trx) =>
          membershipEffects.recordInvitationAccepted(user, invitation, trx),
      })
      return {
        users,
        authorize: memberships.authorize,
        mapRegistrationFields: (data) => ({
          name: accountUsers.requireRegistrationDisplayName(data),
        }),
        onInvitationAccepted: withInvitationEvidence(memberships.onInvitationAccepted),
        onAccountDeletingTransaction: withAdmissionCleanup(
          membershipEffects.withDeletionRecords(memberships.onAccountDeletingTransaction)
        ),
        onCredentialsChangedTransaction: async (user, context, trx) => {
          const rules = await admissionRules()
          return rules.onCredentialsChangedTransaction(user, context, trx)
        },
      }
    })
    masqueradeCallbacks.register(async () => {
      const { MasqueradeAuthorityService, nativeAdapter } =
        await import('#services/auth/masquerade_authority_service')
      const masqueradeAuthority = await container.make(MasqueradeAuthorityService)
      return { native: nativeAdapter, permissions: masqueradeAuthority.masqueradePermissions }
    })
    passwordConfirmationAuthorization.register(async () => {
      const { PasswordConfirmationService } =
        await import('#services/auth/password_confirmation_service')
      const passwordConfirmations = await container.make(PasswordConfirmationService)
      return (context, request) =>
        passwordConfirmations.authorizePasswordConfirmation(context, request)
    })
  }
}
