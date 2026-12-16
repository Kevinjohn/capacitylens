import ProductException from '#exceptions/product_exception'

/** The installation holds more than one company, which accounts do not support. */
export default class MultipleCompaniesException extends ProductException {
  static status = 409
  static code = 'E_MULTIPLE_COMPANIES'
  static message =
    'This installation has more than one company. Accounts need a single-company database.'
}
