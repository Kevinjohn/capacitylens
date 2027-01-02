/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'health.live': {
    methods: ["GET","HEAD"],
    pattern: '/health/live',
    tokens: [[0,"health"],[0,"live"]],
    types: placeholder as Registry['health.live']['types'],
  },
  'health.ready': {
    methods: ["GET","HEAD"],
    pattern: '/health/ready',
    tokens: [[0,"health"],[0,"ready"]],
    types: placeholder as Registry['health.ready']['types'],
  },
  'api.planning.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/planning',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"planning"]],
    types: placeholder as Registry['api.planning.show']['types'],
  },
  'api.planning_archive.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/planning/archive',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"planning"],[0,"archive"]],
    types: placeholder as Registry['api.planning_archive.show']['types'],
  },
  'api.planning_events.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/planning/events',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"planning"],[0,"events"]],
    types: placeholder as Registry['api.planning_events.show']['types'],
  },
  'api.planning_mutations.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/planning/mutations',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"planning"],[0,"mutations"]],
    types: placeholder as Registry['api.planning_mutations.store']['types'],
  },
  'api.first_company_setup.store': {
    methods: ["POST"],
    pattern: '/api/v1/installation/company',
    tokens: [[0,"api"],[0,"v1"],[0,"installation"],[0,"company"]],
    types: placeholder as Registry['api.first_company_setup.store']['types'],
  },
  'api.companies.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"]],
    types: placeholder as Registry['api.companies.index']['types'],
  },
  'api.companies.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"]],
    types: placeholder as Registry['api.companies.store']['types'],
  },
  'api.company_language.update': {
    methods: ["PUT"],
    pattern: '/api/v1/companies/:companyId/language',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"language"]],
    types: placeholder as Registry['api.company_language.update']['types'],
  },
  'api.import_previews.store': {
    methods: ["POST"],
    pattern: '/api/v1/import/preview',
    tokens: [[0,"api"],[0,"v1"],[0,"import"],[0,"preview"]],
    types: placeholder as Registry['api.import_previews.store']['types'],
  },
  'api.imports.store': {
    methods: ["POST"],
    pattern: '/api/v1/import',
    tokens: [[0,"api"],[0,"v1"],[0,"import"]],
    types: placeholder as Registry['api.imports.store']['types'],
  },
  'api.csv_import_previews.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/csv-imports/preview',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"csv-imports"],[0,"preview"]],
    types: placeholder as Registry['api.csv_import_previews.store']['types'],
  },
  'api.csv_imports.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/csv-imports',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"csv-imports"]],
    types: placeholder as Registry['api.csv_imports.store']['types'],
  },
  'api.company_export.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/export',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"export"]],
    types: placeholder as Registry['api.company_export.show']['types'],
  },
  'api.company_anonymisations.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/anonymisation',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"anonymisation"]],
    types: placeholder as Registry['api.company_anonymisations.store']['types'],
  },
  'api.resource_anonymisations.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/resources/:id/anonymisation',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"resources"],[1,"id"],[0,"anonymisation"]],
    types: placeholder as Registry['api.resource_anonymisations.store']['types'],
  },
  'api.example_data.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/example-data',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"example-data"]],
    types: placeholder as Registry['api.example_data.store']['types'],
  },
  'api.getting_started.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/getting-started',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"getting-started"]],
    types: placeholder as Registry['api.getting_started.show']['types'],
  },
  'api.getting_started.update': {
    methods: ["PUT"],
    pattern: '/api/v1/companies/:companyId/getting-started',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"getting-started"]],
    types: placeholder as Registry['api.getting_started.update']['types'],
  },
  'api.product_orientation.update': {
    methods: ["PUT"],
    pattern: '/api/v1/companies/:companyId/orientation',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"orientation"]],
    types: placeholder as Registry['api.product_orientation.update']['types'],
  },
  'api.session.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/auth/me',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"me"]],
    types: placeholder as Registry['api.session.show']['types'],
  },
  'api.new_account.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/account',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"account"]],
    types: placeholder as Registry['api.new_account.store']['types'],
  },
  'api.session.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/session',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"session"]],
    types: placeholder as Registry['api.session.store']['types'],
  },
  'api.password_reset_requests.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/password-reset/requests',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"password-reset"],[0,"requests"]],
    types: placeholder as Registry['api.password_reset_requests.store']['types'],
  },
  'api.password_resets.show': {
    methods: ["POST"],
    pattern: '/api/v1/auth/password-reset/preview',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"password-reset"],[0,"preview"]],
    types: placeholder as Registry['api.password_resets.show']['types'],
  },
  'api.password_resets.update': {
    methods: ["PUT"],
    pattern: '/api/v1/auth/password-reset',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"password-reset"]],
    types: placeholder as Registry['api.password_resets.update']['types'],
  },
  'api.email_verifications.show': {
    methods: ["POST"],
    pattern: '/api/v1/auth/email-verification/preview',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"email-verification"],[0,"preview"]],
    types: placeholder as Registry['api.email_verifications.show']['types'],
  },
  'api.email_verifications.update': {
    methods: ["PUT"],
    pattern: '/api/v1/auth/email-verification',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"email-verification"]],
    types: placeholder as Registry['api.email_verifications.update']['types'],
  },
  'api.password_confirmations.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/password-confirmation',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"password-confirmation"]],
    types: placeholder as Registry['api.password_confirmations.store']['types'],
  },
  'api.password.update': {
    methods: ["PUT"],
    pattern: '/api/v1/auth/password',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"password"]],
    types: placeholder as Registry['api.password.update']['types'],
  },
  'api.account.update': {
    methods: ["PATCH"],
    pattern: '/api/v1/auth/account',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"account"]],
    types: placeholder as Registry['api.account.update']['types'],
  },
  'api.account.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/auth/account',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"account"]],
    types: placeholder as Registry['api.account.destroy']['types'],
  },
  'api.email_verification_requests.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/email-verification/requests',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"email-verification"],[0,"requests"]],
    types: placeholder as Registry['api.email_verification_requests.store']['types'],
  },
  'api.session.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/auth/session',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"session"]],
    types: placeholder as Registry['api.session.destroy']['types'],
  },
  'api.bootstrap.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/bootstrap',
    tokens: [[0,"api"],[0,"v1"],[0,"bootstrap"]],
    types: placeholder as Registry['api.bootstrap.show']['types'],
  },
  'api.team.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/team',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"team"]],
    types: placeholder as Registry['api.team.show']['types'],
  },
  'api.company_audit_events.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/audit-events',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"audit-events"]],
    types: placeholder as Registry['api.company_audit_events.index']['types'],
  },
  'api.members.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/members',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"members"]],
    types: placeholder as Registry['api.members.index']['types'],
  },
  'api.members.update': {
    methods: ["PUT","PATCH"],
    pattern: '/api/v1/companies/:companyId/members/:userId',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"members"],[1,"userId"]],
    types: placeholder as Registry['api.members.update']['types'],
  },
  'api.member_status.update': {
    methods: ["PATCH"],
    pattern: '/api/v1/companies/:companyId/members/:userId/status',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"members"],[1,"userId"],[0,"status"]],
    types: placeholder as Registry['api.member_status.update']['types'],
  },
  'api.member_sessions.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/companies/:companyId/members/:userId/sessions',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"members"],[1,"userId"],[0,"sessions"]],
    types: placeholder as Registry['api.member_sessions.destroy']['types'],
  },
  'api.invitations.store': {
    methods: ["POST"],
    pattern: '/api/v1/invitations',
    tokens: [[0,"api"],[0,"v1"],[0,"invitations"]],
    types: placeholder as Registry['api.invitations.store']['types'],
  },
  'api.invitations.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/companies/:companyId/invitations',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"invitations"]],
    types: placeholder as Registry['api.invitations.index']['types'],
  },
  'api.invitations.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/companies/:companyId/invitations/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"invitations"],[1,"id"]],
    types: placeholder as Registry['api.invitations.destroy']['types'],
  },
  'api.invitation_deliveries.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/invitations/:id/deliveries',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"invitations"],[1,"id"],[0,"deliveries"]],
    types: placeholder as Registry['api.invitation_deliveries.store']['types'],
  },
  'api.invitation_links.show': {
    methods: ["POST"],
    pattern: '/api/v1/invitations/preview',
    tokens: [[0,"api"],[0,"v1"],[0,"invitations"],[0,"preview"]],
    types: placeholder as Registry['api.invitation_links.show']['types'],
  },
  'api.invitation_acceptances.store': {
    methods: ["POST"],
    pattern: '/api/v1/invitations/acceptance',
    tokens: [[0,"api"],[0,"v1"],[0,"invitations"],[0,"acceptance"]],
    types: placeholder as Registry['api.invitation_acceptances.store']['types'],
  },
  'api.admission.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admission',
    tokens: [[0,"api"],[0,"v1"],[0,"admission"]],
    types: placeholder as Registry['api.admission.show']['types'],
  },
  'api.admission_requests.store': {
    methods: ["POST"],
    pattern: '/api/v1/admission/requests',
    tokens: [[0,"api"],[0,"v1"],[0,"admission"],[0,"requests"]],
    types: placeholder as Registry['api.admission_requests.store']['types'],
  },
  'api.admission_requests.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admission/requests',
    tokens: [[0,"api"],[0,"v1"],[0,"admission"],[0,"requests"]],
    types: placeholder as Registry['api.admission_requests.index']['types'],
  },
  'api.admission_decisions.store': {
    methods: ["POST"],
    pattern: '/api/v1/admission/requests/:userId/decisions',
    tokens: [[0,"api"],[0,"v1"],[0,"admission"],[0,"requests"],[1,"userId"],[0,"decisions"]],
    types: placeholder as Registry['api.admission_decisions.store']['types'],
  },
  'api.memberships.store': {
    methods: ["POST"],
    pattern: '/api/v1/admission/membership',
    tokens: [[0,"api"],[0,"v1"],[0,"admission"],[0,"membership"]],
    types: placeholder as Registry['api.memberships.store']['types'],
  },
  'api.member_resource_link.update': {
    methods: ["PUT"],
    pattern: '/api/v1/companies/:companyId/members/:userId/resource-link',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"members"],[1,"userId"],[0,"resource-link"]],
    types: placeholder as Registry['api.member_resource_link.update']['types'],
  },
  'api.member_resource_link.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/companies/:companyId/members/:userId/resource-link',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"members"],[1,"userId"],[0,"resource-link"]],
    types: placeholder as Registry['api.member_resource_link.destroy']['types'],
  },
  'api.masquerade.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/masquerade',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"masquerade"]],
    types: placeholder as Registry['api.masquerade.store']['types'],
  },
  'api.masquerade.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/masquerade',
    tokens: [[0,"api"],[0,"v1"],[0,"masquerade"]],
    types: placeholder as Registry['api.masquerade.destroy']['types'],
  },
  'api.masquerade.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/masquerade',
    tokens: [[0,"api"],[0,"v1"],[0,"masquerade"]],
    types: placeholder as Registry['api.masquerade.show']['types'],
  },
  'api.ownership_transfers.store': {
    methods: ["POST"],
    pattern: '/api/v1/companies/:companyId/ownership-transfer',
    tokens: [[0,"api"],[0,"v1"],[0,"companies"],[1,"companyId"],[0,"ownership-transfer"]],
    types: placeholder as Registry['api.ownership_transfers.store']['types'],
  },
  'api.diagnostics.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/diagnostics',
    tokens: [[0,"api"],[0,"v1"],[0,"diagnostics"]],
    types: placeholder as Registry['api.diagnostics.show']['types'],
  },
  'api.not_found': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/*',
    tokens: [[0,"api"],[0,"v1"],[2,"*"]],
    types: placeholder as Registry['api.not_found']['types'],
  },
  'spa_fallback': {
    methods: ["GET","HEAD"],
    pattern: '/*',
    tokens: [[2,"*"]],
    types: placeholder as Registry['spa_fallback']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
