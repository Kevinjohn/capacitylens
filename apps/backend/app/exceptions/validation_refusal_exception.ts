import ProductException from '#exceptions/product_exception'

/**
 * Input the product refuses after request validation passed, such as a domain rule. It answers
 * 422, as a request validation failure does, so the browser reads one status for invalid input.
 */
export default class ValidationRefusalException extends ProductException {
  static status = 422
  static code = 'E_VALIDATION_REFUSAL'
  static message = 'Validation failed.'

  constructor(message?: string) {
    super(message)
  }
}
