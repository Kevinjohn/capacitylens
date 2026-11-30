import RefusalException from '#exceptions/refusal_exception'

/** A password confirmation request whose intent cannot be confirmed, such as an invalid import document. */
export default class InvalidPasswordConfirmationException extends RefusalException {
  static status = 400
  static code = 'E_PASSWORD_CONFIRMATION_INVALID_REQUEST'
  static message = 'Invalid password confirmation.'
}
