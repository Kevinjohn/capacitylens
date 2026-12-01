import capacitylens from '#config/capacitylens'
import mail from '@adonisjs/mail/services/main'
import type { BaseMail } from '@adonisjs/mail'

/** Whether this installation can send email, and the one way product code sends a mail class. */
export class MailDeliveryService {
  /** Reports whether this installation can send email. */
  isMailConfigured(): boolean {
    return capacitylens.mailConfigured
  }

  /** Sends one mail through the default mailer; rejects when delivery fails. */
  async send(message: BaseMail): Promise<void> {
    await mail.send(message)
  }
}
