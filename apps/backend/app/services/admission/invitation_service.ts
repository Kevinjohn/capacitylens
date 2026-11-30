import { inject } from '@adonisjs/core'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { InvitationAnswerService } from '#services/admission/invitation_answer_service'

/** Reads a company's invitations through the Account Kit. */
@inject()
export class InvitationService {
  #invitations: InvitationAnswerService

  constructor(invitations: InvitationAnswerService) {
    this.#invitations = invitations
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
