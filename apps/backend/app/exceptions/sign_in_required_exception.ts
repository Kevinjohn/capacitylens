import ProductException from '#exceptions/product_exception'

/** What the sign-in screen may offer a signed-out caller. */
interface SignInScreenOptions {
  passwordResetEmail: boolean
  needsSetup: boolean
  /** Open sign-up is enabled and can complete: mail is configured and the company exists. */
  allowOpenSignUp?: boolean
}

/**
 * The caller is signed out. The sign-in screen's answer also carries setup, password-reset and
 * open sign-up metadata; a gated route's answer carries none.
 */
export default class SignInRequiredException extends ProductException {
  static status = 401
  static code = 'E_SIGN_IN_REQUIRED'
  static message = 'Sign-in required.'

  readonly #signInScreen?: SignInScreenOptions

  constructor(signInScreen?: SignInScreenOptions) {
    super()
    this.#signInScreen = signInScreen
  }

  protected override details() {
    if (!this.#signInScreen) return {}
    return {
      passwordResetEmail: this.#signInScreen.passwordResetEmail,
      ...(this.#signInScreen.needsSetup ? { needsSetup: true } : {}),
      ...(this.#signInScreen.allowOpenSignUp ? { allowOpenSignUp: true } : {}),
    }
  }
}
