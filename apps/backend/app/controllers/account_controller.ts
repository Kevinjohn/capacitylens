import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import passwordConfirmations from '@kevinjohn/adonisjs-confirm-action-with-password/services/main'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import AccountDeletionCommittedException from '#exceptions/account_deletion_committed_exception'
import User from '#models/user'
import { AccountNameNotificationService } from '#services/account_kit/account_name_notification_service'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { deleteAccountValidator, updateAccountValidator } from '#validators/account'

/** The signed-in identity's own account. */
@inject()
export default class AccountController {
  #accountRequests: AccountRequestService
  #nameNotifications: AccountNameNotificationService

  constructor(
    accountRequests: AccountRequestService,
    nameNotifications: AccountNameNotificationService
  ) {
    this.#accountRequests = accountRequests
    this.#nameNotifications = nameNotifications
  }

  /** Updates the signed-in identity's display name and sends a best-effort confirmation email. */
  async update({ auth, request, logger, serialize }: HttpContext) {
    const { name } = await request.validateUsing(updateAccountValidator, {
      data: request.body(),
    })
    const input = await auth.use('web').current()
    const outcome = await db.transaction(async (trx) => {
      const user = await User.query({ client: trx })
        .where('id', input.userId)
        .forUpdate()
        .firstOrFail()
      const previousName = user.displayName
      if (previousName === name) {
        return { changed: false, email: user.email, previousName, name }
      }
      user.displayName = name
      await user.useTransaction(trx).save()
      return { changed: true, email: user.email, previousName, name }
    })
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
}
