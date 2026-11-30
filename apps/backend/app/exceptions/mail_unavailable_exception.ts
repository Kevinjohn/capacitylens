import ProductException from '#exceptions/product_exception'

/** The request needs email delivery, which the operator has not configured. */
export default class MailUnavailableException extends ProductException {
  static status = 503
  static code = 'E_MAIL_UNAVAILABLE'
  static message = 'Email delivery is not configured. Ask your administrator.'

  /** Not reported: the 503 is an expected outcome of the server's configuration. */
  report() {}
}
