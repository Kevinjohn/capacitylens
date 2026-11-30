import RefusalException from '#exceptions/refusal_exception'

/** First-company setup is closed: a company exists, or the caller is not the installation's sole identity. */
export default class CompanySetupUnavailableException extends RefusalException {
  static status = 409
  static code = 'E_COMPANY_SETUP_UNAVAILABLE'
  static message = 'First company setup is unavailable for this installation.'
}
