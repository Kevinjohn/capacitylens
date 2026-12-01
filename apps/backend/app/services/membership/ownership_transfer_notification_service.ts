import { inject } from '@adonisjs/core'
import type { Logger } from '@adonisjs/core/logger'
import { MailDeliveryService } from '#services/mail_delivery_service'
import OwnershipTransferNotification, {
  type OwnershipTransferPerson,
} from '#mails/ownership_transfer_notification'

/** The company and the two people an ownership transfer notifies, read in its transaction. */
export interface OwnershipTransferParties {
  companyName: string
  fromUser: OwnershipTransferPerson
  toUser: OwnershipTransferPerson
}

/**
 * Emails the outgoing and the incoming Owner after an ownership transfer commits. Delivery is
 * best effort: a failure is logged without addresses and never undoes or fails the transfer.
 */
@inject()
export class OwnershipTransferNotificationService {
  #mailDelivery: MailDeliveryService

  constructor(mailDelivery: MailDeliveryService) {
    this.#mailDelivery = mailDelivery
  }

  /** Sends both notices independently; an installation without email sends nothing. */
  async notifyTransfer(parties: OwnershipTransferParties, logger: Logger) {
    if (!this.#mailDelivery.isMailConfigured()) return
    const notices = this.#notices(parties)
    const results = await Promise.allSettled(
      notices.map((notice) => this.#mailDelivery.send(notice))
    )
    results.forEach((result, index) => {
      const notice = notices[index]
      if (result.status === 'fulfilled') return
      // The logger's `err` serializer keeps the error class and code, never the message, which
      // for an SMTP failure can quote the recipient's address.
      logger.warn(
        {
          code: 'OWNERSHIP_TRANSFER_NOTIFICATION_FAILED',
          recipientRole: notice.recipientRole,
          err: result.reason,
        },
        'Ownership transfer notification failed'
      )
    })
  }

  #notices({ companyName, fromUser, toUser }: OwnershipTransferParties) {
    const notices: OwnershipTransferNotification[] = []
    if (fromUser.email) {
      notices.push(
        new OwnershipTransferNotification('previousOwner', fromUser.email, companyName, toUser)
      )
    }
    if (toUser.email) {
      notices.push(
        new OwnershipTransferNotification('newOwner', toUser.email, companyName, fromUser)
      )
    }
    return notices
  }
}
