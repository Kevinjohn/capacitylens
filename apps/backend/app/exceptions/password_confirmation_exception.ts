import ProductException from '#exceptions/product_exception'

export default class PasswordConfirmationException extends ProductException {
  static status = 403
  static code = 'E_PASSWORD_CONFIRMATION_REQUIRED'
  static message = 'Confirm this action again.'
}
