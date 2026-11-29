import ProductException from '#exceptions/product_exception'

/** The record or company the write names does not exist. */
export default class EntityNotFoundException extends ProductException {
  static status = 404
  static code = 'E_ENTITY_NOT_FOUND'
  static message = 'Record not found.'
}
