import { inject } from '@adonisjs/core'
import type { Logger } from '@adonisjs/core/logger'
import string from '@adonisjs/core/helpers/string'
import { MailDeliveryService } from '#services/mail_delivery_service'

/** The people and company an ownership transfer notification names, read in its transaction. */
export interface OwnershipTransferNotificationPayload {
  companyName: string
  fromUser: { email: string | null; name: string | null }
  toUser: { email: string | null; name: string | null }
}

type RecipientRole = 'previousOwner' | 'newOwner'

interface Notice {
  recipientRole: RecipientRole
  to: string
  subject: string
  /** Paragraphs as plain text; each is escaped for the HTML body. */
  paragraphs: string[]
}

/** How a person is named in a notification: their name, else their address. */
function label(person: OwnershipTransferNotificationPayload['fromUser']): string {
  const name = person.name?.trim()
  if (name) return name
  return person.email ?? 'another member'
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
  async notifyTransfer(payload: OwnershipTransferNotificationPayload, logger: Logger) {
    if (!this.#mailDelivery.isMailConfigured()) return
    const notices = this.#notices(payload)
    const results = await Promise.allSettled(notices.map((notice) => this.#send(notice)))
    results.forEach((result, index) => {
      const notice = notices[index]
      if (result.status === 'fulfilled') return
      const reason: unknown = result.reason
      const errorCode =
        reason instanceof Error && 'code' in reason && typeof reason.code === 'string'
          ? reason.code
          : undefined
      logger.warn(
        {
          code: 'OWNERSHIP_TRANSFER_NOTIFICATION_FAILED',
          recipientRole: notice.recipientRole,
          errorCode,
        },
        'Ownership transfer notification failed'
      )
    })
  }

  #notices({ companyName, fromUser, toUser }: OwnershipTransferNotificationPayload): Notice[] {
    const notices: Notice[] = []
    if (fromUser.email) {
      notices.push({
        recipientRole: 'previousOwner',
        to: fromUser.email,
        subject: `Ownership of ${companyName} was transferred`,
        paragraphs: [
          `Ownership of ${companyName} has been transferred to ${label(toUser)}.`,
          'Your role in the company is now Admin.',
          'If you did not authorise this change, contact your administrator and change your password immediately.',
        ],
      })
    }
    if (toUser.email) {
      notices.push({
        recipientRole: 'newOwner',
        to: toUser.email,
        subject: `You are now the Owner of ${companyName}`,
        paragraphs: [
          `${label(fromUser)} transferred ownership of ${companyName} to you.`,
          'You now have full Owner permissions for the company.',
        ],
      })
    }
    return notices
  }

  async #send(notice: Notice) {
    await this.#mailDelivery.send((message) => {
      message
        .to(notice.to)
        .subject(notice.subject)
        .text(notice.paragraphs.join('\n\n'))
        .html(notice.paragraphs.map((text) => `<p>${string.escapeHTML(text)}</p>`).join('\n'))
    })
  }
}
