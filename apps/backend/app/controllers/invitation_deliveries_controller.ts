import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import { InvitationAnswerService } from '#services/admission/invitation_answer_service'
import { InvitationService } from '#services/admission/invitation_service'
import { resendInvitationValidator } from '#validators/invitation'

/** Sends an open invitation again with a new link. */
@inject()
export default class InvitationDeliveriesController {
  #invitations: InvitationAnswerService
  #companyInvitations: InvitationService

  constructor(invitations: InvitationAnswerService, companyInvitations: InvitationService) {
    this.#invitations = invitations
    this.#companyInvitations = companyInvitations
  }

  async store({ signIn, request, response, logger, serialize }: HttpContext) {
    const { params } = await request.validateUsing(resendInvitationValidator)
    const { id } = params
    const actorId = await this.#invitations.requireInvitationManager(signIn, params.companyId)
    // Another company's invitation is refused exactly as a missing one is.
    const resend = () =>
      accountKit.invitations.resend({ actorId, invitationId: id, scope: params.companyId })
    if (!this.#companyInvitations.isMailConfigured()) {
      const view = await this.#invitations.issueWithoutMail(resend)
      response.header('Cache-Control', 'no-store')
      response.header('Referrer-Policy', 'no-referrer')
      if (view) return serialize(view)
      logger.warn({ code: 'INVITATION_LINK_CAPTURE_FAILED' }, 'Invitation resend link unavailable')
      return response.accepted(
        await serialize({ committed: true, emailed: false, linkUnavailable: true })
      )
    }
    try {
      const invitation = await resend()
      return serialize({ ...this.#invitations.buildInvitationView(invitation), emailed: true })
    } catch (error) {
      // A committed resend whose email failed is answered 202.
      if (!isCommittedFailure(error)) throw error
      return response.accepted(await serialize({ committed: true, emailed: false }))
    }
  }
}
