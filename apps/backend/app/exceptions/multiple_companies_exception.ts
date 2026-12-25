import ProductException from '#exceptions/product_exception'

/** The person has no membership and the installation holds more than one company they could join. */
export default class MultipleCompaniesException extends ProductException {
  static status = 409
  static code = 'E_MULTIPLE_COMPANIES'
  static message =
    'This installation has more than one company, so you cannot choose one to join. Ask an Owner or Admin to invite you at a different email address.'
}
