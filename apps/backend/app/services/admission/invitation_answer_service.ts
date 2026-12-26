import { inject } from '@adonisjs/core'
import type { Invitation } from '@kevinjohn/adonisjs-account-kit/types'
import {
  E_ACCOUNT_KIT_INVITATION_NOT_FOUND,
  isCommittedFailure,
} from '@kevinjohn/adonisjs-account-kit/errors'
import Company from '#models/company'
import { InvitationLinkCapture } from '#services/admission/invitation_link_capture'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService, type RequestSignIn } from '#services/auth/current_actor_service'
import NotFoundException from '#exceptions/not_found_exception'

/** The checks and shapes the invitation controllers share. */
@inject()
export class InvitationAnswerService {
  #authorization: AuthorizationService
  #currentActor: CurrentActorService
  #linkCapture: InvitationLinkCapture

  constructor(
    authorization: AuthorizationService,
    currentActor: CurrentActorService,
    linkCapture: InvitationLinkCapture
  ) {
    this.#authorization = authorization
    this.#currentActor = currentActor
    this.#linkCapture = linkCapture
  }

  /** The invitation fields a manager sees. */
  buildInvitationView(invitation: Invitation) {
    return {
      id: invitation.id,
      role: invitation.role,
      preauthEmail: invitation.email,
      expiresAt: invitation.expiresAt.toISO(),
      createdAt: invitation.createdAt.toISO(),
    }
  }

  /** Response payload for an invitation issued or rotated when mail delivery is unconfigured. */
  buildManualInvitationView(invitation: Invitation, inviteUrl: string) {
    return {
      ...this.buildInvitationView(invitation),
      emailed: false,
      inviteUrl,
    }
  }

  /**
   * Runs an Account Kit send or resend while mail delivery is unconfigured and returns the view
   * with its one-time link, or null when the invitation committed but the link is unavailable.
   */
  async issueWithoutMail(issue: () => Promise<Invitation>) {
    try {
      const { result, inviteUrl } = await this.#linkCapture.capture(issue)
      return inviteUrl ? this.buildManualInvitationView(result, inviteUrl) : null
    } catch (error) {
      if (!isCommittedFailure(error)) throw error
      return null
    }
  }

  /**
   * Confirms the caller manages invitations for the requested company and, when an invitation id
   * is named, that it does not belong to another company. That refusal is Account Kit's own for a
   * missing invitation, so the answer never reveals that the id exists elsewhere.
   */
  async requireInvitationManager(signIn: RequestSignIn, companyId: string, invitationId?: number) {
    return this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      const { actorId } = await this.#authorization.assertCompanyPermission(
        companyId,
        'invitations:manage',
        { actor, trx }
      )
      const company = await Company.query({ client: trx })
        .where('id', companyId)
        .select('id')
        .first()
      if (!company) {
        throw new NotFoundException('Company not found.')
      }
      if (invitationId !== undefined) {
        const stored = await trx
          .from('account_invitations')
          .where('id', invitationId)
          .select('scope')
          .first()
        if (stored && String(stored.scope) !== companyId) {
          throw new E_ACCOUNT_KIT_INVITATION_NOT_FOUND()
        }
      }
      return actorId
    })
  }
}
