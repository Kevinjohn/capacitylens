/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  health: {
    live: typeof routes['health.live']
    ready: typeof routes['health.ready']
  }
  api: {
    planning: {
      show: typeof routes['api.planning.show']
    }
    planningArchive: {
      show: typeof routes['api.planning_archive.show']
    }
    planningEvents: {
      show: typeof routes['api.planning_events.show']
    }
    planningMutations: {
      store: typeof routes['api.planning_mutations.store']
    }
    firstCompanySetup: {
      store: typeof routes['api.first_company_setup.store']
    }
    companies: {
      index: typeof routes['api.companies.index']
      store: typeof routes['api.companies.store']
    }
    companyLanguage: {
      update: typeof routes['api.company_language.update']
    }
    importPreviews: {
      store: typeof routes['api.import_previews.store']
    }
    imports: {
      store: typeof routes['api.imports.store']
    }
    csvImportPreviews: {
      store: typeof routes['api.csv_import_previews.store']
    }
    csvImports: {
      store: typeof routes['api.csv_imports.store']
    }
    companyExport: {
      show: typeof routes['api.company_export.show']
    }
    companyAnonymisations: {
      store: typeof routes['api.company_anonymisations.store']
    }
    resourceAnonymisations: {
      store: typeof routes['api.resource_anonymisations.store']
    }
    exampleData: {
      store: typeof routes['api.example_data.store']
    }
    gettingStarted: {
      show: typeof routes['api.getting_started.show']
      update: typeof routes['api.getting_started.update']
    }
    productOrientation: {
      update: typeof routes['api.product_orientation.update']
    }
    session: {
      show: typeof routes['api.session.show']
      store: typeof routes['api.session.store']
      destroy: typeof routes['api.session.destroy']
    }
    newAccount: {
      store: typeof routes['api.new_account.store']
    }
    passwordResetRequests: {
      store: typeof routes['api.password_reset_requests.store']
    }
    passwordResets: {
      show: typeof routes['api.password_resets.show']
      update: typeof routes['api.password_resets.update']
    }
    emailVerifications: {
      show: typeof routes['api.email_verifications.show']
      update: typeof routes['api.email_verifications.update']
    }
    passwordConfirmations: {
      store: typeof routes['api.password_confirmations.store']
    }
    password: {
      update: typeof routes['api.password.update']
    }
    account: {
      update: typeof routes['api.account.update']
      destroy: typeof routes['api.account.destroy']
    }
    emailVerificationRequests: {
      store: typeof routes['api.email_verification_requests.store']
    }
    bootstrap: {
      show: typeof routes['api.bootstrap.show']
    }
    team: {
      show: typeof routes['api.team.show']
    }
    companyAuditEvents: {
      index: typeof routes['api.company_audit_events.index']
    }
    members: {
      index: typeof routes['api.members.index']
      update: typeof routes['api.members.update']
    }
    memberStatus: {
      update: typeof routes['api.member_status.update']
    }
    memberSessions: {
      destroy: typeof routes['api.member_sessions.destroy']
    }
    invitations: {
      store: typeof routes['api.invitations.store']
      index: typeof routes['api.invitations.index']
      destroy: typeof routes['api.invitations.destroy']
    }
    invitationDeliveries: {
      store: typeof routes['api.invitation_deliveries.store']
    }
    invitationLinks: {
      show: typeof routes['api.invitation_links.show']
    }
    invitationAcceptances: {
      store: typeof routes['api.invitation_acceptances.store']
    }
    admission: {
      show: typeof routes['api.admission.show']
    }
    admissionRequests: {
      store: typeof routes['api.admission_requests.store']
      index: typeof routes['api.admission_requests.index']
    }
    admissionDecisions: {
      store: typeof routes['api.admission_decisions.store']
    }
    memberships: {
      store: typeof routes['api.memberships.store']
    }
    memberResourceLink: {
      update: typeof routes['api.member_resource_link.update']
      destroy: typeof routes['api.member_resource_link.destroy']
    }
    masquerade: {
      store: typeof routes['api.masquerade.store']
      destroy: typeof routes['api.masquerade.destroy']
      show: typeof routes['api.masquerade.show']
    }
    ownershipTransfers: {
      store: typeof routes['api.ownership_transfers.store']
    }
    diagnostics: {
      show: typeof routes['api.diagnostics.show']
    }
    notFound: typeof routes['api.not_found']
  }
  spaFallback: typeof routes['spa_fallback']
}
