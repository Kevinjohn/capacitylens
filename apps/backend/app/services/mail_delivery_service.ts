import capacitylens from '#config/capacitylens'

/** Whether this installation can send email. */
export class MailDeliveryService {
  /** Reports whether this installation can send email. */
  isMailConfigured(): boolean {
    return capacitylens.mailConfigured
  }
}
