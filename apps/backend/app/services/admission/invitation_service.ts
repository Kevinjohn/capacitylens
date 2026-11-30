import { inject } from '@adonisjs/core'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import { InvitationAnswerService } from '#services/admission/invitation_answer_service'
import { MailDeliveryService } from '#services/mail_delivery_service'

/** A company's invitations through the Account Kit, and the mail delivery sending one needs. */
@inject()
export class InvitationService {
  #invitations: InvitationAnswerService
  #mailDelivery: MailDeliveryService

  constructor(invitations: InvitationAnswerService, mailDelivery: MailDeliveryService) {
    this.#invitations = invitations
    this.#mailDelivery = mailDelivery
  }

  /** Refuses with 503 unless mail is configured: an invitation is only ever delivered by email. */
  requireMailDelivery() {
    if (!this.#mailDelivery.isMailConfigured()) {
      throw new MailUnavailableException(
        'Invitations need email delivery. Ask your administrator to configure mail.'
      )
    }
  }

  /** Every open invitation of the company: the Kit pages at 100, and a small company's are read in full. */
  async listOpenInvitations(actorId: string, companyId: string) {
    const invites = []
    let cursor: string | undefined
    do {
      const page = await accountKit.invitations.list({
        actorId,
        limit: 100,
        cursor,
        scope: companyId,
      })
      invites.push(...page.items.map((item) => this.#invitations.buildInvitationView(item)))
      cursor = page.nextCursor ?? undefined
    } while (cursor)
    return invites
  }
}
