import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import { InvitationAnswerService } from '#services/admission/invitation_answer_service'
import { captureInvitationLink } from '#services/admission/invitation_link_capture'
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
    if (!this.#companyInvitations.isMailConfigured()) {
      try {
        const { result: invitation, inviteUrl } = await captureInvitationLink(() =>
          accountKit.invitations.resend({ actorId, invitationId: id })
        )
        response.header('Cache-Control', 'no-store')
        response.header('Referrer-Policy', 'no-referrer')
        if (!inviteUrl) {
          logger.warn(
            { code: 'INVITATION_LINK_CAPTURE_FAILED' },
            'Invitation resend link capture did not receive a URL'
          )
          return response.accepted(
            await serialize({ committed: true, emailed: false, linkUnavailable: true })
          )
        }
        return serialize(this.#invitations.buildManualInvitationView(invitation, inviteUrl))
      } catch (error) {
        if (!isCommittedFailure(error)) throw error
        logger.warn(
          { code: 'INVITATION_LINK_CAPTURE_FAILED' },
          'Invitation resend link issuance failed after commit'
        )
        return response.accepted(
          await serialize({ committed: true, emailed: false, linkUnavailable: true })
        )
      }
    }
    try {
      const invitation = await accountKit.invitations.resend({ actorId, invitationId: id })
      return serialize({ ...this.#invitations.buildInvitationView(invitation), emailed: true })
    } catch (error) {
      // A committed resend whose email failed is answered 202.
      if (!isCommittedFailure(error)) throw error
      return response.accepted(await serialize({ committed: true, emailed: false }))
    }
  }
}
