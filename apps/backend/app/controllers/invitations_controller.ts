import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import { InvitationAnswerService } from '#services/admission/invitation_answer_service'
import { captureInvitationLink } from '#services/admission/invitation_link_capture'
import { InvitationService } from '#services/admission/invitation_service'
import InvitationTransformer from '#transformers/invitation_transformer'
import {
  createInvitationValidator,
  listInvitationsValidator,
  revokeInvitationValidator,
} from '#validators/invitation'

/**
 * Company invitations through the Account Kit: it owns the token, its one lifetime and the email.
 * The Kit re-checks the sender's access inside the transaction that stores the invitation.
 */
@inject()
export default class InvitationsController {
  #invitations: InvitationAnswerService
  #companyInvitations: InvitationService

  constructor(invitations: InvitationAnswerService, companyInvitations: InvitationService) {
    this.#invitations = invitations
    this.#companyInvitations = companyInvitations
  }

  async store({ signIn, request, response, logger, serialize }: HttpContext) {
    const body = await request.validateUsing(createInvitationValidator)
    const { email } = body
    const actorId = await this.#invitations.requireInvitationManager(signIn, body.companyId)
    if (!this.#companyInvitations.isMailConfigured()) {
      try {
        const { result: invitation, inviteUrl } = await captureInvitationLink(() =>
          accountKit.invitations.send({
            actorId,
            email,
            role: body.role,
            scope: body.companyId,
          })
        )
        response.header('Cache-Control', 'no-store')
        response.header('Referrer-Policy', 'no-referrer')
        if (!inviteUrl) {
          logger.warn(
            { code: 'INVITATION_LINK_CAPTURE_FAILED' },
            'Invitation link capture did not receive a URL'
          )
          return response.accepted(
            await serialize({ committed: true, emailed: false, linkUnavailable: true })
          )
        }
        return response.created(
          await serialize(this.#invitations.buildManualInvitationView(invitation, inviteUrl))
        )
      } catch (error) {
        if (!isCommittedFailure(error)) throw error
        logger.warn(
          { code: 'INVITATION_LINK_CAPTURE_FAILED' },
          'Invitation link issuance failed after commit'
        )
        return response.accepted(
          await serialize({ committed: true, emailed: false, linkUnavailable: true })
        )
      }
    }
    try {
      const invitation = await accountKit.invitations.send({
        actorId,
        email,
        role: body.role,
        scope: body.companyId,
      })
      return response.created(
        await serialize({ ...this.#invitations.buildInvitationView(invitation), emailed: true })
      )
    } catch (error) {
      // A committed invitation whose email failed is logged and answered 202.
      if (!isCommittedFailure(error)) throw error
      logger.warn({ code: 'INVITATION_DELIVERY_FAILED' }, 'Invitation delivery failed')
      return response.accepted(await serialize({ committed: true, emailed: false }))
    }
  }

  async index({ signIn, request, serialize }: HttpContext) {
    const { params, ...query } = await request.validateUsing(listInvitationsValidator)
    const actorId = await this.#invitations.requireInvitationManager(signIn, params.companyId)
    const page = await this.#companyInvitations.listPage(
      actorId,
      params.companyId,
      query,
      request.url()
    )
    return serialize(InvitationTransformer.paginate(page.entries, page.meta))
  }

  async destroy({ signIn, request, response }: HttpContext) {
    const { params } = await request.validateUsing(revokeInvitationValidator)
    const { id } = params
    const actorId = await this.#invitations.requireInvitationManager(signIn, params.companyId)
    await accountKit.invitations.revoke({ actorId, invitationId: id })
    return response.noContent()
  }
}
