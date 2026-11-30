import RefusalException from '#exceptions/refusal_exception'

/** A gated route's caller has no valid sign-in. */
export default class SessionRequiredException extends RefusalException {
  static status = 401
  static code = 'E_SIGN_IN_REQUIRED'
  static message = 'Sign-in required.'
}
