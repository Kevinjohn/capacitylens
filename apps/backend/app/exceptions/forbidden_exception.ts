import ProductException from '#exceptions/product_exception'

/** The caller's membership does not allow the action. */
export default class ForbiddenException extends ProductException {
  static status = 403
  static code = 'E_FORBIDDEN'
  static message = 'Forbidden.'
}
