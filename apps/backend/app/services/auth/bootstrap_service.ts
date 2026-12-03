import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { E_ACCOUNT_KIT_INVALID_SESSION } from '@kevinjohn/adonisjs-account-kit/errors'
import SignInRequiredException from '#exceptions/sign_in_required_exception'
import { CurrentActorService, type RequestSignIn } from '#services/auth/current_actor_service'
import { MasqueradeControlService } from '#services/auth/masquerade_control_service'
import { SessionService } from '#services/auth/session_service'
import { CompanyDirectoryService } from '#services/company_directory_service'
import CompanySummaryTransformer, {
  type CompanySummary,
} from '#transformers/company_summary_transformer'

/**
 * Composes initial browser boot state in one read: masquerade status and context proof,
 * signed-in session and admission gates, and the enterable company directory when admitted.
 */
@inject()
export class BootstrapService {
  #currentActor: CurrentActorService
  #masqueradeControl: MasqueradeControlService
  #sessions: SessionService
  #companyDirectory: CompanyDirectoryService

  constructor(
    currentActor: CurrentActorService,
    masqueradeControl: MasqueradeControlService,
    sessions: SessionService,
    companyDirectory: CompanyDirectoryService
  ) {
    this.#currentActor = currentActor
    this.#masqueradeControl = masqueradeControl
    this.#sessions = sessions
    this.#companyDirectory = companyDirectory
  }

  async #signedOutBootstrap() {
    const signInOptions = await this.#sessions.readSignInScreenOptions()
    return {
      masquerade: { active: false as const, masqueradeToken: null },
      session: {
        authenticated: false as const,
        ...signInOptions,
      },
      companies: null,
    }
  }

  async read(signIn: RequestSignIn) {
    let signedIn: Awaited<ReturnType<CurrentActorService['getSignedInSession']>>
    try {
      signedIn = await this.#currentActor.getSignedInSession(signIn)
    } catch (error) {
      if (error instanceof E_ACCOUNT_KIT_INVALID_SESSION) {
        return this.#signedOutBootstrap()
      }
      throw error
    }
    if (!signedIn) return this.#signedOutBootstrap()

    let masquerade: Awaited<ReturnType<MasqueradeControlService['readCurrentMasquerade']>>
    try {
      masquerade = await this.#masqueradeControl.readCurrentMasquerade(db.connection(), undefined)
    } catch (error) {
      if (error instanceof E_ACCOUNT_KIT_INVALID_SESSION) {
        return this.#signedOutBootstrap()
      }
      throw error
    }

    if (masquerade.active) {
      return {
        masquerade,
        session: null,
        companies: null,
      }
    }

    let session: Awaited<ReturnType<SessionService['readSession']>>
    try {
      session = await this.#sessions.readSession(signIn)
    } catch (error) {
      if (error instanceof SignInRequiredException) {
        return this.#signedOutBootstrap()
      }
      throw error
    }

    const canListCompanies =
      session.emailVerified &&
      session.admission.admitted &&
      !session.companySetupRequired &&
      !session.membershipRequired

    if (!canListCompanies) {
      return {
        masquerade,
        session: { authenticated: true as const, ...session },
        companies: null,
      }
    }

    const summaries = await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
      this.#companyDirectory.listEnterableCompanies(actor.userId, trx)
    )

    return {
      masquerade,
      session: { authenticated: true as const, ...session },
      companies:
        summaries === null
          ? { ambiguous: true as const, items: [] as CompanySummary[] }
          : {
              ambiguous: false as const,
              items: summaries.map((summary) => new CompanySummaryTransformer(summary).toObject()),
            },
    }
  }
}
