import { inject } from '@adonisjs/core'
import { SimplePaginator } from '@adonisjs/lucid/database'
import { ROLES } from '@capacitylens/shared/account/types'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import { InvitationAnswerService } from '#services/admission/invitation_answer_service'
import { MailDeliveryService } from '#services/mail_delivery_service'

/** Open invitations per page of the invitation list. */
export const INVITATION_PAGE_SIZE = 25

/** An open invitation as a manager sees it. */
export type InvitationView = ReturnType<InvitationAnswerService['buildInvitationView']>

/** Which open invitations to list: a page and the email text to match. */
export interface InvitationListQuery {
  search?: string
  page?: number
}

/** One page of open invitations, and the framework's paginator metadata. */
export interface InvitationList {
  entries: InvitationView[]
  /** The paginator's `getMeta()`, sent as the list's metadata. */
  meta: Record<string, unknown>
}

const ROLE_ORDER: readonly string[] = ROLES

// Role, then email without case, then creation time, then id: the order the list always shows.
function compareInvitations(left: InvitationView, right: InvitationView): number {
  return (
    ROLE_ORDER.indexOf(left.role) - ROLE_ORDER.indexOf(right.role) ||
    left.preauthEmail.localeCompare(right.preauthEmail, undefined, { sensitivity: 'base' }) ||
    (left.createdAt ?? '').localeCompare(right.createdAt ?? '') ||
    left.id - right.id
  )
}

/** A company's invitations through the Account Kit, and the mail delivery sending one needs. */
@inject()
export class InvitationService {
  #invitations: InvitationAnswerService
  #mailDelivery: MailDeliveryService

  constructor(invitations: InvitationAnswerService, mailDelivery: MailDeliveryService) {
    this.#invitations = invitations
    this.#mailDelivery = mailDelivery
  }

  /** Refuses with 503 unless mail is configured: an invitation is only ever delivered by email. */
  requireMailDelivery() {
    if (!this.#mailDelivery.isMailConfigured()) {
      throw new MailUnavailableException(
        'Invitations need email delivery. Ask your administrator to configure mail.'
      )
    }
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

  /**
   * One page of the company's open invitations whose email contains `query.search`, without case.
   * The Kit lists invitations by cursor and cannot search, and a company holds tens of them, so
   * every open invitation is read and then matched, ordered and paged here. Invitations order by
   * role, then email, then creation time, then id; a page past the end returns the last page. The
   * metadata's page URLs carry `baseUrl` and the search.
   */
  async listPage(
    actorId: string,
    companyId: string,
    query: InvitationListQuery,
    baseUrl: string
  ): Promise<InvitationList> {
    const search = query.search?.trim() ?? ''
    const needle = search.toLowerCase()
    const open = await this.listOpenInvitations(actorId, companyId)
    const matching = open
      .filter((invitation) => invitation.preauthEmail.toLowerCase().includes(needle))
      .sort(compareInvitations)
    const lastPage = Math.max(1, Math.ceil(matching.length / INVITATION_PAGE_SIZE))
    const page = Math.min(query.page ?? 1, lastPage)
    const start = (page - 1) * INVITATION_PAGE_SIZE
    const paginator = new SimplePaginator(
      matching.length,
      INVITATION_PAGE_SIZE,
      page,
      ...matching.slice(start, start + INVITATION_PAGE_SIZE)
    )
    paginator.baseUrl(baseUrl).queryString(search === '' ? {} : { search })
    return { entries: paginator.all(), meta: paginator.getMeta() }
  }
}
