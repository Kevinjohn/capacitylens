import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import type { BaseModel } from '@adonisjs/lucid/orm'
import { withScopeColumn } from '@kevinjohn/adonisjs-lucid-scoped-models'

const scopeByCompany = withScopeColumn({ column: 'company_id', allowUnscoped: false })

/** Require an explicit company on product queries and preserve application-assigned primary keys. */
export function withCompanyScope<T extends NormalizeConstructor<typeof BaseModel>>(Superclass: T) {
  return Object.assign(scopeByCompany(Superclass), { selfAssignPrimaryKey: true })
}
