import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { E_ACCOUNT_KIT_INVALID_SESSION } from '@kevinjohn/adonisjs-account-kit/errors'
import { CurrentActorService, type RequestSignIn } from '#services/auth/current_actor_service'
import { MasqueradeControlService } from '#services/auth/masquerade_control_service'
import { SessionService } from '#services/auth/session_service'
import { CompanyDirectoryService } from '#services/company_directory_service'
import CompanySummaryTransformer, {
  type CompanySummary,
} from '#transformers/company_summary_transformer'

/** Options for composing the boot read. */
export interface BootstrapReadOptions {
  /** The company the page is in, so an active view-as mode reports it when it still holds there. */
  companyId?: string
  /** Whether to query the enterable company directory when every session gate is open. Defaults to true. */
  includeCompanies?: boolean
}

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

  /**
   * The session gates and, when requested and allowed by the gates, the enterable companies, in one
   * limited transaction. The gates read the confirmed address and admission that `GET /companies`
   * requires, under the same lock, so the listing needs no second transaction. `summaries` is
   * `undefined` when a gate is closed or the directory is omitted.
   */
  readSessionAndDirectory(
    signIn: RequestSignIn,
    options?: Pick<BootstrapReadOptions, 'includeCompanies'>
  ) {
    const includeCompanies = options?.includeCompanies !== false
    return this.#currentActor.withActor(
      signIn,
      async ({ actor, trx }) => {
        const session = await this.#sessions.readSessionGates(actor, trx)
        const canListCompanies =
          includeCompanies &&
          session.emailVerified &&
          session.admission.admitted &&
          !session.companySetupRequired &&
          !session.membershipRequired
        const summaries = canListCompanies
          ? await this.#companyDirectory.listEnterableCompanies(actor.userId, trx)
          : undefined
        return { session, summaries }
      },
      { limited: true }
    )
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

  /**
   * The boot state. `options.companyId` is the company the page is in: an active view-as mode
   * reports that company when it still holds there, as `GET /masquerade?companyId` does.
   */
  async read(signIn: RequestSignIn, options?: BootstrapReadOptions) {
    // An absent or no longer valid sign-in reads as null here.
    if (!(await this.#currentActor.getSignedInSession(signIn))) return this.#signedOutBootstrap()

    const requestedCompanyId = options?.companyId
    const includeCompanies = options?.includeCompanies !== false

    let masquerade: Awaited<ReturnType<MasqueradeControlService['readCurrentMasquerade']>>
    try {
      masquerade = await this.#masqueradeControl.readCurrentMasquerade(
        db.connection(),
        requestedCompanyId
      )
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

    let read: Awaited<ReturnType<BootstrapService['readSessionAndDirectory']>>
    try {
      read = await this.readSessionAndDirectory(signIn, { includeCompanies })
    } catch (error) {
      if (error instanceof E_ACCOUNT_KIT_INVALID_SESSION) return this.#signedOutBootstrap()
      throw error
    }
    const { session, summaries } = read

    if (summaries === undefined) {
      return {
        masquerade,
        session: { authenticated: true as const, ...session },
        companies: null,
      }
    }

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
