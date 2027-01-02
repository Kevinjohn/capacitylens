/* eslint-disable prettier/prettier */
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractRawResponse, ExtractResponse, Method, PathWithRegistry, PatternsByMethod, RouteWithRegistry } from '@tuyau/core/types'
import type { InferInput } from '@vinejs/vine/types'
import type { routes } from './index.ts'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'health.live': {
    methods: ["GET","HEAD"]
    pattern: '/health/live'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['live']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['live']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['live']>>>
    }
  }
  'health.ready': {
    methods: ["GET","HEAD"]
    pattern: '/health/ready'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['ready']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['ready']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['ready']>>>
    }
  }
  'api.planning.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/planning'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/planning').planningReadValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planning_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planning_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/planning_controller').default['show']>>>
    }
  }
  'api.planning_archive.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/planning/archive'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/planning').planningArchiveValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planning_archive_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planning_archive_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/planning_archive_controller').default['show']>>>
    }
  }
  'api.planning_events.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/planning/events'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/planning').planningEventsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planning_events_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planning_events_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/planning_events_controller').default['show']>>>
    }
  }
  'api.planning_mutations.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/planning/mutations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/planning').planningMutationValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/planning').planningMutationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planning_mutations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planning_mutations_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/planning_mutations_controller').default['store']>>>
    }
  }
  'api.first_company_setup.store': {
    methods: ["POST"]
    pattern: '/api/v1/installation/company'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/first_company_setup').createFirstCompanyValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/first_company_setup').createFirstCompanyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/first_company_setup_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/first_company_setup_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/first_company_setup_controller').default['store']>>>
    }
  }
  'api.companies.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/companies_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/companies_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/companies_controller').default['index']>>>
    }
  }
  'api.companies.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/first_company_setup').createFirstCompanyValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/first_company_setup').createFirstCompanyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/companies_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/companies_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/companies_controller').default['store']>>>
    }
  }
  'api.company_language.update': {
    methods: ["PUT"]
    pattern: '/api/v1/companies/:companyId/language'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/company_language').updateCompanyLanguageValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/company_language').updateCompanyLanguageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/company_language_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/company_language_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/company_language_controller').default['update']>>>
    }
  }
  'api.import_previews.store': {
    methods: ["POST"]
    pattern: '/api/v1/import/preview'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/import').previewImportValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/import').previewImportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/import_previews_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/import_previews_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/import_previews_controller').default['store']>>>
    }
  }
  'api.imports.store': {
    methods: ["POST"]
    pattern: '/api/v1/import'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/import').applyImportValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/import').applyImportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/imports_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/imports_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/imports_controller').default['store']>>>
    }
  }
  'api.csv_import_previews.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/csv-imports/preview'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/csv_import').previewCsvImportValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/csv_import').previewCsvImportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_import_previews_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_import_previews_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/csv_import_previews_controller').default['store']>>>
    }
  }
  'api.csv_imports.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/csv-imports'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/csv_import').applyCsvImportValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/csv_import').applyCsvImportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_imports_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_imports_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/csv_imports_controller').default['store']>>>
    }
  }
  'api.company_export.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/export'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/export').showCompanyExportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/company_export_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/company_export_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/company_export_controller').default['show']>>>
    }
  }
  'api.company_anonymisations.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/anonymisation'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/anonymisation').anonymiseCompanyValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/anonymisation').anonymiseCompanyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/company_anonymisations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/company_anonymisations_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/company_anonymisations_controller').default['store']>>>
    }
  }
  'api.resource_anonymisations.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/resources/:id/anonymisation'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/anonymisation').anonymiseResourceValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/anonymisation').anonymiseResourceValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/resource_anonymisations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/resource_anonymisations_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/resource_anonymisations_controller').default['store']>>>
    }
  }
  'api.example_data.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/example-data'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/example_data').createExampleDataValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/example_data').createExampleDataValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/example_data_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/example_data_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/example_data_controller').default['store']>>>
    }
  }
  'api.getting_started.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/getting-started'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/getting_started').showGettingStartedValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/getting_started_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/getting_started_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/getting_started_controller').default['show']>>>
    }
  }
  'api.getting_started.update': {
    methods: ["PUT"]
    pattern: '/api/v1/companies/:companyId/getting-started'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/getting_started').updateGettingStartedValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/getting_started').updateGettingStartedValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/getting_started_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/getting_started_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/getting_started_controller').default['update']>>>
    }
  }
  'api.product_orientation.update': {
    methods: ["PUT"]
    pattern: '/api/v1/companies/:companyId/orientation'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/product_orientation').updateProductOrientationValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/product_orientation').updateProductOrientationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/product_orientation_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/product_orientation_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/product_orientation_controller').default['update']>>>
    }
  }
  'api.session.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/auth/me'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/session_controller').default['show']>>>
    }
  }
  'api.new_account.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/account'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/new_account').signUpValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/new_account').signUpValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>>
    }
  }
  'api.session.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/session'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/session').signInValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/session').signInValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>>
    }
  }
  'api.password_reset_requests.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/password-reset/requests'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/password_reset_request').requestResetValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/password_reset_request').requestResetValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_requests_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_requests_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_reset_requests_controller').default['store']>>>
    }
  }
  'api.password_resets.show': {
    methods: ["POST"]
    pattern: '/api/v1/auth/password-reset/preview'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/password_reset').inspectResetValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/password_reset').inspectResetValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_resets_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_resets_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_resets_controller').default['show']>>>
    }
  }
  'api.password_resets.update': {
    methods: ["PUT"]
    pattern: '/api/v1/auth/password-reset'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/password_reset').resetPasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/password_reset').resetPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_resets_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_resets_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_resets_controller').default['update']>>>
    }
  }
  'api.email_verifications.show': {
    methods: ["POST"]
    pattern: '/api/v1/auth/email-verification/preview'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/verification').inspectVerificationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/verification').inspectVerificationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verifications_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verifications_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/email_verifications_controller').default['show']>>>
    }
  }
  'api.email_verifications.update': {
    methods: ["PUT"]
    pattern: '/api/v1/auth/email-verification'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/verification').completeVerificationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/verification').completeVerificationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verifications_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verifications_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/email_verifications_controller').default['update']>>>
    }
  }
  'api.password_confirmations.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/password-confirmation'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/password_confirmation').confirmPasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/password_confirmation').confirmPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_confirmations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_confirmations_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_confirmations_controller').default['store']>>>
    }
  }
  'api.password.update': {
    methods: ["PUT"]
    pattern: '/api/v1/auth/password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/password').changePasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/password').changePasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_controller').default['update']>>>
    }
  }
  'api.account.update': {
    methods: ["PATCH"]
    pattern: '/api/v1/auth/account'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/account').updateAccountValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/account').updateAccountValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/account_controller').default['update']>>>
    }
  }
  'api.account.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/auth/account'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/account').deleteAccountValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/account').deleteAccountValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>>
    }
  }
  'api.email_verification_requests.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/email-verification/requests'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verification_requests_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verification_requests_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/email_verification_requests_controller').default['store']>>>
    }
  }
  'api.session.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/auth/session'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
    }
  }
  'api.bootstrap.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/bootstrap'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/bootstrap').showBootstrapValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/bootstrap_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/bootstrap_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/bootstrap_controller').default['show']>>>
    }
  }
  'api.team.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/team'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/team').showTeamValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/team_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/team_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/team_controller').default['show']>>>
    }
  }
  'api.company_audit_events.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/audit-events'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/audit_event').listAuditEventsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/company_audit_events_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/company_audit_events_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/company_audit_events_controller').default['index']>>>
    }
  }
  'api.members.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/members'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/member').listMembersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/members_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/members_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/members_controller').default['index']>>>
    }
  }
  'api.members.update': {
    methods: ["PUT","PATCH"]
    pattern: '/api/v1/companies/:companyId/members/:userId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/member').changeRoleValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; userId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/member').changeRoleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/members_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/members_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/members_controller').default['update']>>>
    }
  }
  'api.member_status.update': {
    methods: ["PATCH"]
    pattern: '/api/v1/companies/:companyId/members/:userId/status'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/member').changeStatusValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; userId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/member').changeStatusValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/member_status_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/member_status_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/member_status_controller').default['update']>>>
    }
  }
  'api.member_sessions.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/companies/:companyId/members/:userId/sessions'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/member').revokeMemberSessionsValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; userId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/member').revokeMemberSessionsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/member_sessions_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/member_sessions_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/member_sessions_controller').default['destroy']>>>
    }
  }
  'api.invitations.store': {
    methods: ["POST"]
    pattern: '/api/v1/invitations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invitation').createInvitationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/invitation').createInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['store']>>>
    }
  }
  'api.invitations.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/companies/:companyId/invitations'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/invitation').listInvitationsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['index']>>>
    }
  }
  'api.invitations.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/companies/:companyId/invitations/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invitation').revokeInvitationValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/invitation').revokeInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/invitations_controller').default['destroy']>>>
    }
  }
  'api.invitation_deliveries.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/invitations/:id/deliveries'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invitation').resendInvitationValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/invitation').resendInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invitation_deliveries_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invitation_deliveries_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/invitation_deliveries_controller').default['store']>>>
    }
  }
  'api.invitation_links.show': {
    methods: ["POST"]
    pattern: '/api/v1/invitations/preview'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invitation').showInvitationLinkValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/invitation').showInvitationLinkValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invitation_links_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invitation_links_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/invitation_links_controller').default['show']>>>
    }
  }
  'api.invitation_acceptances.store': {
    methods: ["POST"]
    pattern: '/api/v1/invitations/acceptance'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invitation').acceptInvitationSignUpValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/invitation').acceptInvitationSignUpValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invitation_acceptances_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invitation_acceptances_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/invitation_acceptances_controller').default['store']>>>
    }
  }
  'api.admission.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admission'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admission_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admission_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admission_controller').default['show']>>>
    }
  }
  'api.admission_requests.store': {
    methods: ["POST"]
    pattern: '/api/v1/admission/requests'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admission_requests_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admission_requests_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admission_requests_controller').default['store']>>>
    }
  }
  'api.admission_requests.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admission/requests'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admission').admissionQueryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admission_requests_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admission_requests_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admission_requests_controller').default['index']>>>
    }
  }
  'api.admission_decisions.store': {
    methods: ["POST"]
    pattern: '/api/v1/admission/requests/:userId/decisions'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admission').decideAdmissionValidator)>>
      paramsTuple: [ParamValue]
      params: { userId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admission').decideAdmissionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admission_decisions_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admission_decisions_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admission_decisions_controller').default['store']>>>
    }
  }
  'api.memberships.store': {
    methods: ["POST"]
    pattern: '/api/v1/admission/membership'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/memberships_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/memberships_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/memberships_controller').default['store']>>>
    }
  }
  'api.member_resource_link.update': {
    methods: ["PUT"]
    pattern: '/api/v1/companies/:companyId/members/:userId/resource-link'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/member_resource').setLinkValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; userId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/member_resource').setLinkValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/member_resource_link_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/member_resource_link_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/member_resource_link_controller').default['update']>>>
    }
  }
  'api.member_resource_link.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/companies/:companyId/members/:userId/resource-link'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/member_resource').clearLinkValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { companyId: ParamValue; userId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/member_resource').clearLinkValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/member_resource_link_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/member_resource_link_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/member_resource_link_controller').default['destroy']>>>
    }
  }
  'api.masquerade.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/masquerade'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/masquerade').startMasqueradeValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/masquerade').startMasqueradeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['store']>>>
    }
  }
  'api.masquerade.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/masquerade'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/masquerade').endMasqueradeValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/masquerade').endMasqueradeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['destroy']>>>
    }
  }
  'api.masquerade.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/masquerade'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/masquerade').showMasqueradeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/masquerade_controller').default['show']>>>
    }
  }
  'api.ownership_transfers.store': {
    methods: ["POST"]
    pattern: '/api/v1/companies/:companyId/ownership-transfer'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ownership').transferOwnershipValidator)>>
      paramsTuple: [ParamValue]
      params: { companyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/ownership').transferOwnershipValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ownership_transfers_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ownership_transfers_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/ownership_transfers_controller').default['store']>>>
    }
  }
  'api.diagnostics.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/diagnostics'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/diagnostics_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/diagnostics_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/diagnostics_controller').default['show']>>>
    }
  }
  'api.not_found': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/*'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { '*': ParamValue[] }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/not_found_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/not_found_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/not_found_controller').default['handle']>>>
    }
  }
  'spa_fallback': {
    methods: ["GET","HEAD"]
    pattern: '/*'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { '*': ParamValue[] }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spa_fallback_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spa_fallback_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/spa_fallback_controller').default['handle']>>>
    }
  }
}

export namespace Route {
  export type Request<Name extends keyof typeof routes> = RouteWithRegistry.Request<typeof routes, Name>
  export type Response<Name extends keyof typeof routes> = RouteWithRegistry.Response<typeof routes, Name>
  export type Params<Name extends keyof typeof routes> = RouteWithRegistry.Params<typeof routes, Name>
  export type Body<Name extends keyof typeof routes> = RouteWithRegistry.Body<typeof routes, Name>
  export type Query<Name extends keyof typeof routes> = RouteWithRegistry.Query<typeof routes, Name>
  export type Error<Name extends keyof typeof routes> = RouteWithRegistry.Error<typeof routes, Name>
}

export namespace Path {
  export type Request<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Request<typeof routes, M, P>
  export type Response<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Response<typeof routes, M, P>
  export type Params<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Params<typeof routes, M, P>
  export type Body<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Body<typeof routes, M, P>
  export type Query<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Query<typeof routes, M, P>
  export type Error<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Error<typeof routes, M, P>
}
