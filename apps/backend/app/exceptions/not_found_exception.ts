import ProductException from '#exceptions/product_exception'

/** The named record is missing, or the caller may not know it exists. */
export default class NotFoundException extends ProductException {
  static status = 404
  static code = 'E_NOT_FOUND'
}
