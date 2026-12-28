import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import AccountMemberResource from '#models/account_member_resource'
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
    const rows = await Resource.forScope(companyId, { client: trx })
      .where('kind', 'person')
      .whereNull('archivedAt')
      .select('id', 'name', 'jobTitle')
    return rows.map((row) => ({
      resourceId: String(row.id),
      label: String(row.name ?? row.jobTitle),
    }))
  }

  /** Lists the resources linked to a member of the company, in id order. */
  async listLinkedResourceIds(trx: TransactionClientContract, companyId: string) {
    const links = await AccountMemberResource.forScope(companyId, { client: trx })
      .select('resourceId')
      .orderBy('resourceId', 'asc')
    return links.map((link) => link.resourceId)
  }

  /** Reads a selected set of same-company association fields, keyed by member ID. */
  async readMemberFields(trx: TransactionClientContract, companyId: string, userIds: string[]) {
    if (userIds.length === 0) return new Map<string, MemberResourceFields>()
    const links = await AccountMemberResource.forScope(companyId, { client: trx })
      .from(`${AccountMemberResource.table} as link`)
      .leftJoin(`${Resource.table} as resource`, function () {
        this.on('resource.id', '=', 'link.resource_id').andOn(
          'resource.company_id',
          '=',
          'link.company_id'
        )
      })
      .whereIn('link.user_id', userIds)
      .select(
        'link.user_id',
        'link.resource_id',
        'link.revision',
        'resource.name',
        'resource.archived_at'
      )
      .pojo<{
        user_id: string
        resource_id: string
        revision: string
        name: string | null
        archived_at: string | null
      }>()
    const result = new Map<string, MemberResourceFields>()
    for (const userId of userIds) result.set(userId, { resourceLink: null })
    for (const link of links) {
      result.set(link.user_id, {
        resourceLink: {
          resourceId: link.resource_id,
          revision: link.revision,
          resourceName: link.name,
          resourceStatus: link.archived_at ? 'archived' : 'active',
        },
      })
    }
    return result
  }
}
