import capacitylens from '#config/capacitylens'
import mail from '@adonisjs/mail/services/main'
import type { MessageComposeCallback } from '@adonisjs/mail/types'

/** Whether this installation can send email, and the one way product code sends it. */
export class MailDeliveryService {
  /** Reports whether this installation can send email. */
  isMailConfigured(): boolean {
    return capacitylens.mailConfigured
  }

  /** Sends one message through the default mailer; rejects when delivery fails. */
  async send(compose: MessageComposeCallback): Promise<void> {
    await mail.send(compose)
  }
}
