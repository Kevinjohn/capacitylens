import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import UnknownInvitationLinkException from '#exceptions/unknown_invitation_link_exception'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { InvitationAnswerService } from '#services/admission/invitation_answer_service'
import { InvitationService } from '#services/admission/invitation_service'
import { PasswordSignInService } from '#services/auth/password_sign_in_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import InvitationTransformer from '#transformers/invitation_transformer'
import {
  acceptInvitationSignUpValidator,
  createInvitationValidator,
  listInvitationsValidator,
  resendInvitationValidator,
  revokeInvitationValidator,
  showInvitationLinkValidator,
} from '#validators/invitation'
import { requestData } from '#validators/request_rules'

/**
 * Company invitations through the Account Kit: sending, listing, revoking, resending, previewing
 * and accepting invitations. The Kit owns the token, its one lifetime and the email, and re-checks
 * the sender's access inside the transaction that stores the invitation.
 */
@inject()
export default class InvitationsController {
  #invitations: InvitationAnswerService
  #companyInvitations: InvitationService
  #installationCompany: InstallationCompanyService
  #passwordSignIn: PasswordSignInService
  #accountRequests: AccountRequestService

  constructor(
    invitations: InvitationAnswerService,
    companyInvitations: InvitationService,
    installationCompany: InstallationCompanyService,
    passwordSignIn: PasswordSignInService,
    accountRequests: AccountRequestService
  ) {
    this.#invitations = invitations
    this.#companyInvitations = companyInvitations
    this.#installationCompany = installationCompany
    this.#passwordSignIn = passwordSignIn
    this.#accountRequests = accountRequests
  }

  async store({ signIn, request, response, logger, serialize }: HttpContext) {
    const body = await request.validateUsing(createInvitationValidator)
    const { email } = body
    const actorId = await this.#invitations.requireInvitationManager(signIn, body.companyId)
    if (!this.#companyInvitations.isMailConfigured()) {
      const view = await this.#invitations.issueWithoutMail(() =>
        accountKit.invitations.send({ actorId, email, role: body.role, scope: body.companyId })
      )
      response.header('Cache-Control', 'no-store')
      response.header('Referrer-Policy', 'no-referrer')
      if (view) return response.created(await serialize(view))
      logger.warn({ code: 'INVITATION_LINK_CAPTURE_FAILED' }, 'Invitation link unavailable')
      return response.accepted(
        await serialize({ committed: true, emailed: false, linkUnavailable: true })
      )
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

  /** Sends an open invitation again with a new link. */
  async deliver({ signIn, request, response, logger, serialize }: HttpContext) {
    const { params } = await request.validateUsing(resendInvitationValidator)
    const { id } = params
    const actorId = await this.#invitations.requireInvitationManager(signIn, params.companyId)
    if (!this.#companyInvitations.isMailConfigured()) {
      const view = await this.#invitations.issueWithoutMail(() =>
        accountKit.invitations.resend({ actorId, invitationId: id })
      )
      response.header('Cache-Control', 'no-store')
      response.header('Referrer-Policy', 'no-referrer')
      if (view) return serialize(view)
      logger.warn({ code: 'INVITATION_LINK_CAPTURE_FAILED' }, 'Invitation resend link unavailable')
      return response.accepted(
        await serialize({ committed: true, emailed: false, linkUnavailable: true })
      )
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

  /** What an invitation link offers, without spending it. */
  async preview({ request, serialize }: HttpContext) {
    const { token } = await request.validateUsing(showInvitationLinkValidator, {
      data: request.body(),
    })
    const invitation = await accountKit.invitations.inspect({ token })
    if (!invitation) throw new UnknownInvitationLinkException()
    const { companyId, companyName } = await this.#installationCompany.getInstallationCompany()
    return serialize({
      companyId,
      companyName,
      // Before the company exists the role is only bootstrap metadata; setup grants Owner.
      role: companyId ? invitation.role : null,
      email: invitation.email,
    })
  }

  /**
   * Creates the invited identity with a password and signs it in. The Kit refuses an address that
   * already has an account; a repeated request after a lost response gets the invalid-link answer
   * and the person signs in instead.
   */
  async accept({ signIn, request, response, logger, serialize }: HttpContext) {
    const body = await request.validateUsing(acceptInvitationSignUpValidator, {
      data: requestData(request, request.body()),
    })
    const { name } = body
    let email: string
    try {
      const user = await this.#accountRequests.acceptInvitation({
        token: body.token,
        password: body.password,
        registrationData: { name },
      })
      email = user.email
    } catch (error) {
      // The identity exists; only a follow-up failed, so the person signs in rather than retrying.
      if (isCommittedFailure(error)) {
        return response.accepted(await serialize({ accepted: true, signInRequired: true }))
      }
      throw error
    }
    try {
      return response.created(
        await serialize({
          user: await this.#passwordSignIn.signInWithPassword(signIn, logger, {
            email,
            password: body.password,
            clientAddress: request.ip(),
            userAgent: body.headers['user-agent'],
          }),
        })
      )
    } catch (error) {
      // The account exists, so a failed sign-in is logged and answered as sign-in required.
      logger.warn({ err: error }, 'Sign-in after invitation acceptance failed')
      return response.accepted(await serialize({ accepted: true, signInRequired: true }))
    }
  }
}
