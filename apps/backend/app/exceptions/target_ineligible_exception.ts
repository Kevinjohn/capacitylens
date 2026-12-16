import ProductException from '#exceptions/product_exception'

/** The chosen member cannot receive ownership; the sentence names why. */
export default class TargetIneligibleException extends ProductException {
  static status = 409
  static code = 'E_TARGET_INELIGIBLE'
}
