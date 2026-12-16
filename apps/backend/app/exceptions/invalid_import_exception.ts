import ProductException from '#exceptions/product_exception'

/** The import request's document is not a valid company export. */
export default class InvalidImportException extends ProductException {
  static status = 400
  static code = 'E_INVALID_IMPORT'
  static message = 'Invalid beta import request.'

  readonly path?: string

  constructor(message?: string, options?: ErrorOptions & { path?: string }) {
    super(message, options)
    this.path = options?.path
  }

  /** A display-safe validation failure with a stable path into the beta document. */
  static at(path: string, message: string, options?: ErrorOptions) {
    return new InvalidImportException(`${path}: ${message}`, { ...options, path })
  }
}
