import { inject } from '@adonisjs/core'
import type { Logger } from '@adonisjs/core/logger'
import { MailDeliveryService } from '#services/mail_delivery_service'
import AccountNameNotification from '#mails/account_name_notification'

/** The account holder and display names for a committed display-name change. */
export interface AccountNameChangeNotification {
  email: string | null
  previousName: string | null
  newName: string
}

/**
 * Emails the account holder after a display name change commits. Delivery is best effort:
 * a failure is logged without addresses and never undoes or fails the update.
 */
@inject()
export class AccountNameNotificationService {
  #mailDelivery: MailDeliveryService

  constructor(mailDelivery: MailDeliveryService) {
    this.#mailDelivery = mailDelivery
  }

  /** Sends the display-name change notice; an installation without email sends nothing. */
  async notifyNameChanged(
    change: AccountNameChangeNotification,
    logger: Logger
  ): Promise<{ emailed: boolean }> {
    if (!this.#mailDelivery.isMailConfigured() || !change.email) {
      return { emailed: false }
    }
    try {
      await this.#mailDelivery.send(
        new AccountNameNotification(change.email, change.newName, change.previousName)
      )
      return { emailed: true }
    } catch (error) {
      // The logger's `err` serializer keeps the error class and code, never the message, which
      // for an SMTP failure can quote the recipient's address.
      logger.warn(
        { code: 'ACCOUNT_NAME_NOTIFICATION_FAILED', err: error },
        'Display name change notification failed'
      )
      return { emailed: false }
    }
  }
}
