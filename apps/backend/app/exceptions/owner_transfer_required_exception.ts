import ProductException from '#exceptions/product_exception'

/** The Owner role moves only through ownership transfer. */
export default class OwnerTransferRequiredException extends ProductException {
  static status = 400
  static code = 'E_OWNER_TRANSFER_REQUIRED'
  static message = 'Transfer ownership to assign the Owner role.'
}
