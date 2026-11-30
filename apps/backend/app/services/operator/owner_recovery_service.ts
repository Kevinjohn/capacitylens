import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import type { Trx } from '@kevinjohn/adonisjs-account-kit/types'
import access from '#config/access_control'
import { isAccountEmail, normalizeAccountEmail } from '@capacitylens/shared/account/validation'
import { OperatorDatabase } from '@kevinjohn/adonisjs-sqlite-backup'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { AuditService } from '#services/audit_service'
import User from '#models/user'

const ineligible = 'Recovery requires a sole active Owner with a local password'

/** Stopped-server recovery for a sole Owner who cannot sign in. */
@inject()
export class OwnerRecoveryService {
  #schemaIntegrity: SchemaIntegrityService
  #audit: AuditService

  constructor(schemaIntegrity: SchemaIntegrityService, audit: AuditService) {
    this.#schemaIntegrity = schemaIntegrity
    this.#audit = audit
  }

  async #requireSoleOwnerCompanyIds(userId: string, trx: Pick<Trx, 'from'>) {
    const memberships = await trx
      .from(access.config.membershipsTable)
      .where({ user_id: userId, role: 'owner', status: 'active' })
      .select('scope_id')
    const companyIds: string[] = []
    for (const membership of memberships) {
      const owners = await trx
        .from(access.config.membershipsTable)
        .where({ scope_id: membership.scope_id, role: 'owner', status: 'active' })
        .count('* as n')
        .first()
      if (Number(owners?.n) === 1) companyIds.push(String(membership.scope_id))
    }
    if (!companyIds.length) throw new Error(ineligible)
    return companyIds.sort()
  }

  /**
   * Prints an Account Kit reset link for a sole Owner while the server is stopped. The audit entry
   * is written after issuance; if it fails no link is shown, and the unseen link simply expires.
   */
  async recover(input: { email: string; confirmServerStopped: boolean }) {
    const operator = new OperatorDatabase(db)
    operator.databasePath(input.confirmServerStopped)
    const email = normalizeAccountEmail(input.email)
    if (!isAccountEmail(email)) throw new Error('The target is not a valid account address')
    return operator.run(async () => {
      await this.#schemaIntegrity.assertSchemaIntegrity()
      const user = await User.query({ client: db.connection() })
        .where('email', email)
        .select('id', 'password')
        .first()
      if (!user?.password) throw new Error(ineligible)
      const userId = String(user.id)
      const companyIds = await this.#requireSoleOwnerCompanyIds(userId, db)
      const issued = await accountKit.operator.resetLink({ email, deliver: 'print' })
      if (!issued.url || String(issued.user.id) !== userId) {
        throw new Error('Owner recovery failed; no recovery link was delivered')
      }
      await db.transaction(async (trx) => {
        const now = new Date().toISOString()
        for (const companyId of companyIds) {
          await this.#audit.writeAudit(
            trx,
            {
              companyId,
              actorId: null,
              action: 'identity.owner_recovery_issued',
              entity: 'user',
              entityId: userId,
              fields: ['credential'],
            },
            now
          )
        }
      })
      return { email, userId, companyIds, link: issued.url }
    })
  }
}
