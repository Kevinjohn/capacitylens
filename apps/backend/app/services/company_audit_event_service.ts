import { inject } from '@adonisjs/core'
import { errors as vineErrors } from '@vinejs/vine'
import { isIsoInstant } from '@capacitylens/shared/account/types'
import { AUDIT_ENTRY_RETENTION_MS } from '#services/storage_maintenance_service'
import type { auditActions } from '#services/audit_event'
import { AuthorizationService } from '#services/auth/authorization_service'
import type { ActorTransactionContext } from '#services/auth/current_actor_service'

const PAGE_SIZE = 25

/** Actions that describe visible changes to a company or its planning state. */
const visibleCompanyAuditActions = [
  'member.role_changed',
  'member.status_changed',
  'member.sessions.revoke',
  'ownership.transferred',
  'admission.completed',
  'invitation.accepted',
  'member_resource.linked',
  'member_resource.unlinked',
  'company.initialized',
  'company.language.update',
  'import.applied',
  'import.csv_applied',
  'company.anonymise',
  'company.example_data',
  'company.demo_capture',
  'allocation.create',
  'allocation.create_group',
  'allocation.update',
  'allocation.reassign',
  'allocation.delete',
  'allocation.delete_group',
  'allocation.restore_group',
  'allocation.duplicate',
  'time_off.create',
  'time_off.repeat',
  'time_off.restore_group',
  'time_off.delete_group',
  'time_off.update',
  'time_off.delete',
  'settings.update',
  'catalogue.create',
  'catalogue.update',
  'catalogue.archive',
  'catalogue.restore',
  'catalogue.delete',
  'resource.create',
  'resource.update',
  'resource.archive',
  'resource.restore',
  'closure.create',
  'closure.update',
  'closure.delete',
] as const satisfies readonly (typeof auditActions)[keyof typeof auditActions][]

type AuditEventRow = {
  id: number | string
  recorded_at: string
  action: (typeof visibleCompanyAuditActions)[number]
  actor_id: string | null
  subject_type: string | null
  subject_id: string | null
}

function encodeCursor(row: AuditEventRow): string {
  return Buffer.from(`${row.recorded_at}|${row.id}`).toString('base64url')
}

function decodeCursor(cursor: string) {
  const parts = Buffer.from(cursor, 'base64url').toString('utf8').split('|')
  const [recordedAt, id] = parts
  if (parts.length !== 2 || !isIsoInstant(recordedAt) || !/^[1-9]\d*$/.test(id)) {
    throw new vineErrors.E_VALIDATION_ERROR([
      { message: 'Invalid cursor.', rule: 'cursor', field: 'cursor' },
    ])
  }
  return { recordedAt, id }
}

function memberTarget(row: AuditEventRow) {
  return row.subject_type === 'membership' || row.subject_type === 'member' ? row.subject_id : null
}

/** Owner-only company audit timeline with visibility filtering before stable cursor pagination. */
@inject()
export class CompanyAuditEventService {
  #authorization: AuthorizationService

  constructor(authorization: AuthorizationService) {
    this.#authorization = authorization
  }

  async list(
    context: Pick<ActorTransactionContext, 'actor' | 'trx'>,
    companyId: string,
    cursor?: string
  ) {
    await this.#authorization.assertCompanyPermission(companyId, 'audit:read', context)

    let query = context.trx
      .from('audit_events')
      .where('scope_type', 'company')
      .where('scope_id', companyId)
      .where('source', 'capacitylens')
      .where('outcome', 'succeeded')
      .where('recorded_at', '>=', new Date(Date.now() - AUDIT_ENTRY_RETENTION_MS).toISOString())
      .whereIn('action', [...visibleCompanyAuditActions])
      .select('id', 'recorded_at', 'action', 'actor_id', 'subject_type', 'subject_id')
      .orderBy('recorded_at', 'desc')
      .orderBy('id', 'desc')

    if (cursor) {
      const after = decodeCursor(cursor)
      query = query.whereRaw('(recorded_at, id) < (?, ?)', [after.recordedAt, after.id])
    }

    const rows = (await query.limit(PAGE_SIZE + 1)) as AuditEventRow[]
    const visibleRows = rows.slice(0, PAGE_SIZE)
    const userIds = visibleRows
      .flatMap((row) => [row.actor_id, memberTarget(row)])
      .filter((id): id is string => id !== null)
    const names = new Map<string, string>()
    if (userIds.length > 0) {
      const members = await context.trx
        .from('memberships as member')
        .join('users as member_user', 'member_user.id', 'member.user_id')
        .where('member.scope_id', companyId)
        .where('member.status', 'active')
        .whereIn('member.user_id', userIds)
        .select('member.user_id', 'member_user.display_name')
      for (const member of members) {
        if (
          typeof member.display_name === 'string' &&
          member.display_name.trim() !== '' &&
          !member.display_name.includes('@')
        ) {
          names.set(String(member.user_id), member.display_name)
        }
      }
    }

    const name = (id: string | null) => (id ? (names.get(id) ?? null) : null)
    return {
      items: visibleRows.map((row) => ({
        recordedAt: row.recorded_at,
        action: row.action,
        actorName: name(row.actor_id),
        targetName: name(memberTarget(row)),
      })),
      nextCursor: rows.length > PAGE_SIZE ? encodeCursor(visibleRows[PAGE_SIZE - 1]) : null,
    }
  }
}
