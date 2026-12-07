import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import access from '#config/access_control'
import Resource from '#models/resource'

/** Keeps archived resources identifiable in the member directory. */
export interface MemberResourceLinkProjection {
  resourceId: string
  revision: string
  resourceName: string | null
  resourceStatus: 'active' | 'archived'
}

/** Makes an absent link explicit for every selected member. */
export interface MemberResourceFields {
  resourceLink: MemberResourceLinkProjection | null
}

/** Reads the member/person links an Owner or Admin sees in the member directory. */
export class MemberResourceDirectoryService {
  /** Reads same-company person candidates for an Owner's or Admin's member directory. */
  async readCandidates(trx: TransactionClientContract, companyId: string) {
    const rows = await Resource.query({ client: trx })
      .withScopes((scopes) => scopes.forCompany(companyId))
      .where('kind', 'person')
      .whereNull('archived_at')
      .select('id', 'name', 'job_title')
    return rows.map((row) => ({
      resourceId: String(row.id),
      label: String(row.name ?? row.jobTitle),
    }))
  }

  /** Lists the resources linked to a current member of the company, in id order. */
  async listLinkedResourceIds(trx: TransactionClientContract, companyId: string) {
    const rows = await trx
      .from('account_member_resources as link')
      .join(`${access.config.membershipsTable} as member`, function () {
        this.on('member.user_id', '=', 'link.user_id').andOn(
          'member.scope_id',
          '=',
          'link.company_id'
        )
      })
      .where('link.company_id', companyId)
      .select('link.resource_id')
      .orderBy('link.resource_id', 'asc')
    return rows.map((row: { resource_id: unknown }) => String(row.resource_id))
  }

  /** Reads a selected set of same-company association fields, keyed by member ID. */
  async readMemberFields(trx: TransactionClientContract, companyId: string, userIds: string[]) {
    if (userIds.length === 0) return new Map<string, MemberResourceFields>()
    const links = await trx
      .from('account_member_resources as link')
      .leftJoin('resources as resource', function () {
        this.on('resource.id', '=', 'link.resource_id').andOn(
          'resource.company_id',
          '=',
          'link.company_id'
        )
      })
      .where('link.company_id', companyId)
      .whereIn('link.user_id', userIds)
      .select(
        'link.user_id',
        'link.resource_id',
        'link.revision',
        'resource.name',
        'resource.archived_at'
      )
    const result = new Map<string, MemberResourceFields>()
    for (const userId of userIds) result.set(userId, { resourceLink: null })
    for (const link of links) {
      result.set(String(link.user_id), {
        resourceLink: {
          resourceId: String(link.resource_id),
          revision: String(link.revision),
          resourceName: link.name ?? null,
          resourceStatus: link.archived_at ? 'archived' : 'active',
        },
      })
    }
    return result
  }
}
