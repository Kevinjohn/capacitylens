import RefusalException from '#exceptions/refusal_exception'

/** Password recovery needs email delivery, which the operator has not configured. */
export default class PasswordRecoveryUnavailableException extends RefusalException {
  static status = 404
  static code = 'E_PASSWORD_RECOVERY_UNAVAILABLE'
  static message = 'Password recovery is unavailable.'
}
