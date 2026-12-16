import ProductException from '#exceptions/product_exception'

/** Password recovery needs email delivery, which the operator has not configured. */
export default class PasswordRecoveryUnavailableException extends ProductException {
  static status = 404
  static code = 'E_PASSWORD_RECOVERY_UNAVAILABLE'
  static message = 'Password recovery is unavailable.'
}
