import { test } from '@japa/runner'
import type { ApiRequest } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { seedDataOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { captureMail } from '#tests/helpers/identities'

interface BodyContract {
  /** The route parameters; a route without any has none. */
  params?: (companyId: string) => Record<string, string>
  body: (companyId: string) => Record<string, unknown>
  /** Keys whose value Vine accepts in any form; they have their own parser. */
  untyped?: string[]
  /** Keys validated as a strict boolean or number, refused in string form. */
  scalar?: Record<string, string>
}

const password = 'krypton-password-2026'

const contracts: Record<string, BodyContract> = {
  'api.first_company_setup.store': {
    body: () => ({
      name: 'Wayne Enterprises',
      weekStartsOn: 1,
      timeZone: 'Etc/GMT',
      language: 'en',
    }),
    scalar: { weekStartsOn: '1' },
  },
  'api.companies.store': {
    body: () => ({ name: 'Stark Industries', weekStartsOn: 1, timeZone: 'Etc/GMT' }),
    scalar: { weekStartsOn: '1' },
  },
  'api.import_previews.store': {
    body: (companyId) => ({ companyId, document: {} }),
    untyped: ['document'],
  },
  'api.imports.store': {
    body: (companyId) => ({ companyId, document: {}, baseRevision: 0, confirmationId: 'x' }),
    untyped: ['document'],
    scalar: { baseRevision: '1' },
  },
  'api.csv_import_previews.store': {
    params: (companyId) => ({ companyId }),
    body: () => ({ entity: 'clients', csv: 'name\nAcme' }),
  },
  'api.csv_imports.store': {
    params: (companyId) => ({ companyId }),
    body: () => ({ entity: 'clients', csv: 'name\nAcme', baseRevision: 0 }),
    scalar: { baseRevision: '1' },
  },
  'api.company_anonymisations.store': {
    params: (companyId) => ({ companyId }),
    body: () => ({ confirmationId: 'x' }),
  },
  'api.company_language.update': {
    params: (companyId) => ({ companyId }),
    body: () => ({ language: 'en', confirmationId: 'x' }),
  },
  'api.resource_anonymisations.store': {
    params: (companyId) => ({ companyId, id: 'r1' }),
    body: () => ({}),
  },
  'api.password_confirmations.store': {
    body: (companyId) => ({ action: 'anonymise', companyId, intent: {}, password }),
  },
  'api.password_reset_requests.store': {
    body: () => ({ email: 'clark.kent@wayne.example' }),
  },
  'api.password_resets.show': {
    body: () => ({ token: 'token' }),
  },
  'api.password_resets.update': {
    body: () => ({ token: 'token', newPassword: password }),
  },
  'api.password.update': {
    body: () => ({ currentPassword: password, newPassword: password }),
  },
  'api.account.update': {
    body: () => ({ name: 'Clark Kent' }),
  },
  'api.account.destroy': {
    body: () => ({ currentPassword: password }),
  },
  'api.email_verifications.show': {
    body: () => ({ token: 'token' }),
  },
  'api.email_verifications.update': {
    body: () => ({ token: 'token', password }),
  },
  'api.members.update': {
    params: (companyId) => ({ companyId, userId: 'u1' }),
    body: () => ({ role: 'editor' }),
  },
  'api.member_status.update': {
    params: (companyId) => ({ companyId, userId: 'u1' }),
    body: () => ({ status: 'active' }),
  },
  'api.invitations.store': {
    body: (companyId) => ({ companyId, role: 'viewer', email: 'clark.kent@wayne.example' }),
  },
  'api.invitation_links.show': {
    body: () => ({ token: 'token' }),
  },
  'api.invitation_acceptances.store': {
    body: () => ({ token: 'token', name: 'Clark Kent', password }),
  },
  'api.member_resource_link.update': {
    params: (companyId) => ({ companyId, userId: 'u1' }),
    body: () => ({ resourceId: 'r1', expectedRevision: null }),
  },
  'api.member_resource_link.destroy': {
    params: (companyId) => ({ companyId, userId: 'u1' }),
    body: () => ({ expectedRevision: '1' }),
  },
  'api.masquerade.store': {
    params: (companyId) => ({ companyId }),
    body: () => ({ targetUserId: 'u1' }),
  },
  'api.masquerade.destroy': {
    body: () => ({ token: 'token', reason: 'explicit' }),
  },
  'api.ownership_transfers.store': {
    params: (companyId) => ({ companyId }),
    body: () => ({ toUserId: 'u1', confirmationId: '00000000-0000-0000-0000-000000000000' }),
  },
}

test.group('request body contracts', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(() => limiter.clear())

  test('{$self} refuses unknown keys and wrongly typed values')
    .with(Object.keys(contracts))
    .run(async ({ client, assert }, name) => {
      using mail = captureMail()
      const contract = contracts[name]
      const owner = await seedDataOwner()
      // The route names are data here, so the typed route and body of `visit` are widened.
      const visit = client.visit.bind(client) as unknown as (
        route: string,
        params?: Record<string, string>
      ) => ApiRequest
      const { id: companyId } = await db.from('companies').select('id').firstOrFail()
      const valid = contract.body(companyId)
      const refusals: [string, Record<string, unknown>][] = [
        ['unknown key', { ...valid, extra: true }],
      ]
      for (const key of Object.keys(valid)) {
        if (contract.untyped?.includes(key)) continue
        refusals.push([`${key} as an array`, { ...valid, [key]: [] }])
        const stringForm = contract.scalar?.[key]
        if (stringForm !== undefined) {
          refusals.push([`${key} as a string`, { ...valid, [key]: stringForm }])
        }
      }
      for (const [label, body] of refusals) {
        const response = await signedInAs(visit(name, contract.params?.(companyId)), owner)
          .json(body)
          .send()
        assert.equal(response.status(), 422, `${name}: ${label}`)
        assert.isNotEmpty((response.body() as { errors?: unknown[] }).errors, `${name}: ${label}`)
      }
      mail.mailer.messages.assertNoneSent()
      mail.mailer.messages.assertNoneQueued()
    })
})
