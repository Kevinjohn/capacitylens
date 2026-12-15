import type { ApplicationService } from '@adonisjs/core/types'
import { AccountKitCallbackConfiguration } from '@kevinjohn/adonisjs-account-kit'
import { MasqueradeCallbackRegistration } from '@kevinjohn/adonisjs-masquerade'
import { InvitationLinkCapture } from '#services/admission/invitation_link_capture'
import type { AdmissionRuleService } from '#services/account_kit/admission_rule_service'
import type { MasqueradeAuthorityService } from '#services/auth/masquerade_authority_service'
import type { PasswordConfirmationService } from '#services/auth/password_confirmation_service'

declare module '@adonisjs/core/types' {
  interface ContainerBindings {
    'capacitylens.admission_rules': AdmissionRuleService
    'capacitylens.invitation_link_capture': InvitationLinkCapture
    'capacitylens.masquerade_authority': MasqueradeAuthorityService
    'capacitylens.password_confirmation_rules': PasswordConfirmationService
  }
}

/**
 * Supplies the product callbacks that Account Kit calls, and the Masquerade native adapter. Runs in
 * `boot()`, before the Masquerade provider resolves its callbacks. `config/admission.ts`,
 * `config/masquerade.ts`, `config/password_confirmations.ts` and `config/account_kit.ts` reach the product's rules through
 * the `capacitylens.*` bindings registered here, resolved only when a callback runs.
 *
 * The Kit runs the Account Kit factory while it is still building `AccountKit`. A service that
 * takes the Kit or `AccountAdmission` through its constructor is therefore resolved when its
 * callback runs, never in a factory body: built there, the two would wait on each other and the
 * container would never settle.
 */
export default class PackageCallbacksProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    // One capture slot store, shared by the invitation requests and the Kit's invitation callback.
    this.app.container.singleton(InvitationLinkCapture, () => new InvitationLinkCapture())
    this.app.container.alias('capacitylens.invitation_link_capture', InvitationLinkCapture)
    this.app.container.bind('capacitylens.admission_rules', async (resolver) => {
      const { AdmissionRuleService } = await import('#services/account_kit/admission_rule_service')
      return resolver.make(AdmissionRuleService)
    })
    this.app.container.bind('capacitylens.masquerade_authority', async (resolver) => {
      const { MasqueradeAuthorityService } =
        await import('#services/auth/masquerade_authority_service')
      return resolver.make(MasqueradeAuthorityService)
    })
    this.app.container.bind('capacitylens.password_confirmation_rules', async (resolver) => {
      const { PasswordConfirmationService } =
        await import('#services/auth/password_confirmation_service')
      return resolver.make(PasswordConfirmationService)
    })
  }

  async boot() {
    const container = this.app.container
    const accountKitCallbacks = await container.make(AccountKitCallbackConfiguration)
    const masqueradeCallbacks = await container.make(MasqueradeCallbackRegistration)
    const admissionRules = () => container.make('capacitylens.admission_rules')

    accountKitCallbacks.register(async () => {
      const { accessControlKitCallbacks } =
        await import('@kevinjohn/adonisjs-access-control/account-kit')
      const { withAdmissionCleanup, withInvitationEvidence } =
        await import('@kevinjohn/adonisjs-account-admission')
      const { MembershipEffectService } =
        await import('#services/account_kit/membership_effect_service')
      const { requireRegistrationDisplayName, users } =
        await import('#services/account_kit/account_users')
      const membershipEffects = await container.make(MembershipEffectService)
      // Access Control decides who may invite, creates the invited membership and removes memberships
      // when an account is deleted; the product adds its audit and planning-revision records.
      // Invitations are refused outright if the Account Admission provider is ever missing.
      const memberships = accessControlKitCallbacks({
        admission: 'required',
        onInvitationAccepted: (user, invitation, trx) =>
          membershipEffects.recordInvitationAccepted(user, invitation, trx),
      })
      const recordEvidence = withInvitationEvidence(memberships.onInvitationAccepted)
      const recordEvidenceAndApproval = withInvitationEvidence(memberships.onInvitationAccepted, {
        approve: true,
      })
      return {
        users,
        authorize: memberships.authorize,
        mapRegistrationFields: (data) => ({
          name: requireRegistrationDisplayName(data),
        }),
        // Accepting an invitation also approves the account, so an invited person enters the company
        // without a second Request admission step, but only while the inviter could still send it:
        // an Admin demoted or suspended since sending leaves the invitee waiting for approval.
        onInvitationAccepted: async (user, invitation, trx) => {
          const inviter =
            invitation.inviterId === null ? null : await users.findById(invitation.inviterId, trx)
          const inviterMayApprove =
            inviter !== null &&
            (await memberships.authorize.manageInvitation(inviter, invitation, { trx }))
          const accept = inviterMayApprove ? recordEvidenceAndApproval : recordEvidence
          return accept(user, invitation, trx)
        },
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
      const { nativeAdapter } = await import('#services/auth/masquerade_authority_service')
      return { native: nativeAdapter }
    })
  }
}
