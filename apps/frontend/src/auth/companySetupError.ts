import { m } from '@/i18n'

export type CompanySetupRecoveryErrorCode = 'conflict_verify_failed' | 'refresh_failed'

/** Typed setup recovery refusal so CompanySetup can resolve localized copy during render. */
export class CompanySetupRecoveryError extends Error {
  readonly code: CompanySetupRecoveryErrorCode

  constructor(code: CompanySetupRecoveryErrorCode) {
    super(
      code === 'conflict_verify_failed'
        ? m.company_setup_conflict_verify_failed()
        : m.company_setup_refresh_failed()
    )
    this.code = code
  }
}
