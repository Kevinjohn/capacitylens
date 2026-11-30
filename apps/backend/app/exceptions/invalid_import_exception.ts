import RefusalException from '#exceptions/refusal_exception'

/** The import request's document is not a valid company export. */
export default class InvalidImportException extends RefusalException {
  static status = 400
  static code = 'E_INVALID_IMPORT'
  static message = 'Invalid beta import request.'
}
