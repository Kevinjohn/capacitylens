import { inject } from '@adonisjs/core'
import NotFoundException from '#exceptions/not_found_exception'
import {
  AdmissionDecisionService,
  type TeamAdmissionRequest,
} from '#services/admission/admission_decision_service'
import { InvitationService } from '#services/admission/invitation_service'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService, type RequestSignIn } from '#services/auth/current_actor_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import {
  type MemberDirectory,
  type MemberDirectoryQuery,
  MemberDirectoryService,
} from '#services/membership/member_directory_service'

/** The combined Team & access read for an Owner or Admin. */
export interface TeamRead extends MemberDirectory {
  invites: Awaited<ReturnType<InvitationService['listOpenInvitations']>>
  admissionRequests: TeamAdmissionRequest[]
}

/** Composes members, open invitations and admission requests into one Team & access read. */
@inject()
export class TeamService {
  #currentActor: CurrentActorService
  #authorization: AuthorizationService
  #installationCompany: InstallationCompanyService
  #memberDirectory: MemberDirectoryService
  #companyInvitations: InvitationService
  #decisions: AdmissionDecisionService

  constructor(
    currentActor: CurrentActorService,
    authorization: AuthorizationService,
    installationCompany: InstallationCompanyService,
    memberDirectory: MemberDirectoryService,
    companyInvitations: InvitationService,
    decisions: AdmissionDecisionService
  ) {
    this.#currentActor = currentActor
    this.#authorization = authorization
    this.#installationCompany = installationCompany
    this.#memberDirectory = memberDirectory
    this.#companyInvitations = companyInvitations
    this.#decisions = decisions
  }

  /**
   * Authorizes the caller for member and invitation management on the installation company and
   * reads members, open invitations and admission requests sequentially across the package
   * boundaries so SQLite's single-connection pool never sees nested transactions. `query` picks
   * the member page and search; invitations and admission requests are always complete.
   */
  async read(
    signIn: RequestSignIn,
    companyId: string,
    query: MemberDirectoryQuery = {}
  ): Promise<TeamRead> {
    const current = await signIn.session.current()
    const { actorId, directory } = await this.#currentActor.withActor(
      signIn,
      async ({ actor, trx }) => {
        const authorized = await this.#authorization.assertCompanyPermission(
          companyId,
          'members:manage',
          { actor, trx }
        )
        await this.#authorization.assertCompanyPermission(companyId, 'invitations:manage', {
          actor,
          trx,
        })
        if ((await this.#installationCompany.getInstallationCompanyId(trx)) !== companyId) {
          throw new NotFoundException('Company not found.')
        }
        const memberDirectory = await this.#memberDirectory.read(trx, {
          companyId,
          actor: authorized,
          query,
        })
        return { actorId: authorized.actorId, directory: memberDirectory }
      }
    )

    // Package list operations open their own transactions, so run them outside `withActor`.
    const invites = await this.#companyInvitations.listOpenInvitations(actorId, companyId)
    const admissionRequests = await this.#decisions.listAllRequests({ actorId, current })
    return { ...directory, invites, admissionRequests }
  }
}
