import { inject } from '@adonisjs/core'
import type { Invitation } from '@kevinjohn/adonisjs-account-kit/types'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService, type RequestSignIn } from '#services/auth/current_actor_service'
import NotFoundException from '#exceptions/not_found_exception'
import { InstallationCompanyService } from '#services/installation_company_service'

/** The checks and shapes the invitation controllers share. */
@inject()
export class InvitationAnswerService {
  #authorization: AuthorizationService
  #currentActor: CurrentActorService
  #installationCompany: InstallationCompanyService

  constructor(
    authorization: AuthorizationService,
    currentActor: CurrentActorService,
    installationCompany: InstallationCompanyService
  ) {
    this.#authorization = authorization
    this.#currentActor = currentActor
    this.#installationCompany = installationCompany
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

  /** Confirms the caller manages invitations for this installation's company. */
  async requireInvitationManager(signIn: RequestSignIn, companyId: string) {
    return this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      const { actorId } = await this.#authorization.assertCompanyPermission(
        companyId,
        'invitations:manage',
        { actor, trx }
      )
      if ((await this.#installationCompany.getInstallationCompanyId(trx)) !== companyId) {
        throw new NotFoundException('Company not found.')
      }
      return actorId
    })
  }
}
