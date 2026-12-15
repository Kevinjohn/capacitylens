import { randomBytes } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import passwordConfirmations from '@kevinjohn/adonisjs-confirm-action-with-password/services/main'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import capacitylens from '#config/capacitylens'
import AccountDeletionCommittedException from '#exceptions/account_deletion_committed_exception'
import CredentialUpdateCommittedException from '#exceptions/credential_update_committed_exception'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import SignUpClosedException from '#exceptions/sign_up_closed_exception'
import { AccountNameNotificationService } from '#services/account_kit/account_name_notification_service'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import { MailDeliveryService } from '#services/mail_delivery_service'
import { deleteAccountValidator, updateAccountValidator } from '#validators/account'
import { signUpValidator } from '#validators/new_account'
import { changePasswordValidator } from '#validators/password'
import { confirmPasswordValidator } from '#validators/password_confirmation'
import { requestData } from '#validators/request_rules'

/** Account sign-up, profile, password and action-specific password confirmations. */
@inject()
export default class AccountController {
  #accountRequests: AccountRequestService
  #nameNotifications: AccountNameNotificationService
  #installationCompany: InstallationCompanyService
  #mailDelivery: MailDeliveryService
  #passwordConfirmationRules: PasswordConfirmationService
  #currentActor: CurrentActorService

  constructor(
    accountRequests: AccountRequestService,
    nameNotifications: AccountNameNotificationService,
    installationCompany: InstallationCompanyService,
    mailDelivery: MailDeliveryService,
    passwordConfirmationRules: PasswordConfirmationService,
    currentActor: CurrentActorService
  ) {
    this.#accountRequests = accountRequests
    this.#nameNotifications = nameNotifications
    this.#installationCompany = installationCompany
    this.#mailDelivery = mailDelivery
    this.#passwordConfirmationRules = passwordConfirmationRules
    this.#currentActor = currentActor
  }

  /**
   * Open sign-up, when the operator enables it, creates an unconfirmed identity from an address and
   * a name and emails the confirmation link, where the person chooses their password. Nobody is
   * signed in: someone who submits another person's address gets no password and no session. The
   * identity still needs a confirmed address and admission. The first identity always comes from
   * the bootstrap invitation.
   */
  async store({ request, response, logger, serialize }: HttpContext) {
    const { email, name } = await request.validateUsing(signUpValidator, {
      data: requestData(request, request.body()),
    })
    if (!capacitylens.allowOpenSignUp || (await this.#installationCompany.hasNoCompany())) {
      throw new SignUpClosedException()
    }
    // The new address cannot be confirmed without email, so no account is created.
    if (!this.#mailDelivery.isMailConfigured()) throw new MailUnavailableException()
    // A random password nobody knows keeps the account unusable until confirmation replaces it.
    const placeholderPassword = randomBytes(32).toString('base64url')
    try {
      await this.#accountRequests.registerAccount({
        email,
        password: placeholderPassword,
        registrationData: { name },
      })
    } catch (error) {
      // The account exists; only the confirmation email may be missing, and it can be resent.
      if (!isCommittedFailure(error)) throw error
      logger.warn({ code: 'SIGN_UP_FOLLOW_UP_FAILED' }, 'Sign-up follow-up failed')
      return response.accepted(await serialize({ verificationSent: false }))
    }
    return response.accepted(await serialize({ verificationSent: true }))
  }

  /** Updates the signed-in identity's display name and sends a best-effort confirmation email. */
  async update({ auth, request, logger, serialize }: HttpContext) {
    const { name } = await request.validateUsing(updateAccountValidator)
    const input = await auth.use('web').current()
    const outcome = await this.#accountRequests.updateDisplayName(input, name)
    const { emailed } =
      outcome.changed && outcome.email
        ? await this.#nameNotifications.notifyNameChanged(
            {
              email: outcome.email,
              previousName: outcome.previousName,
              newName: outcome.name,
            },
            logger
          )
        : { emailed: false }
    return serialize({ ok: true, name: outcome.name, changed: outcome.changed, emailed })
  }

  /**
   * Deletes the signed-in identity with its memberships and member links, then ends this sign-in.
   * The password is checked by issuing and spending a `delete-account` password confirmation, scoped
   * to the person's id with no company access, just before Account Kit's deletion transaction.
   * That gives deletion the same wrong-password limit and refusal as other sensitive actions. The
   * Kit's own current-password check stays because it cannot be turned off. An Owner transfers
   * ownership first.
   */
  async destroy({ auth, request, serialize }: HttpContext) {
    const body = await request.validateUsing(deleteAccountValidator, {
      data: request.body(),
    })
    const input = await auth.use('web').current()
    const confirmation = { operation: 'delete-account', scope: String(input.userId), intent: {} }
    const { confirmationId } = await passwordConfirmations.confirmPassword(input, {
      ...confirmation,
      password: body.currentPassword,
    })
    await passwordConfirmations.withConfirmation(
      input,
      { ...confirmation, confirmationId },
      async () => {}
    )
    try {
      await this.#accountRequests.deleteAccountData({
        actorId: input.userId,
        currentPassword: body.currentPassword,
      })
    } catch (error) {
      if (!isCommittedFailure(error)) throw error
      // A committed deletion still ends the session before reporting 503.
      await auth.use('web').forRequest().terminate()
      throw new AccountDeletionCommittedException()
    }
    await auth.use('web').forRequest().terminate()
    return serialize({ ok: true, signedOut: true })
  }

  /** Changes the password and ends every sign-in, this one included. */
  async updatePassword({ auth, request, serialize }: HttpContext) {
    const body = await request.validateUsing(changePasswordValidator, {
      data: request.body(),
    })
    const account = auth.use('web').getUserOrFail()
    try {
      await this.#accountRequests.changePassword({
        actorId: account.id,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
      })
    } catch (error) {
      if (!isCommittedFailure(error)) throw error
      // A committed change still ends the session before reporting 503.
      await auth.use('web').forRequest().terminate()
      throw new CredentialUpdateCommittedException()
    }
    await auth.use('web').forRequest().terminate()
    return serialize({ ok: true, signedOut: true })
  }

  /**
   * Issues an action-specific password confirmation. Confirmations are pruned globally after
   * successful issuance, outside every transaction; a pruning failure cannot fail issuance.
   */
  async confirmPassword({ signIn, request, logger, serialize }: HttpContext) {
    const body = await request.validateUsing(confirmPasswordValidator, {
      data: request.body(),
    })
    await this.#currentActor.withActor(signIn, async ({ actor, trx }) =>
      this.#passwordConfirmationRules.requirePasswordConfirmationActor(
        body.companyId,
        { actor, trx },
        body.action
      )
    )
    const { confirmationId } = await passwordConfirmations.confirmPassword(
      await signIn.session.current(),
      {
        operation: body.action,
        scope: body.companyId,
        intent: body.intent,
        password: body.password,
      }
    )
    try {
      await passwordConfirmations.prune()
    } catch (error) {
      // Pruning is best effort, so its failure is logged and the confirmation stands.
      logger.error(
        { event: 'password_confirmation.prune', err: error },
        'Password confirmation pruning failed'
      )
    }
    return serialize({ confirmationId })
  }
}
