import ProductException from '#exceptions/product_exception'

/**
 * The caller is signed out. The sign-in screen's answer also carries setup and password-reset
 * metadata; a gated route's answer carries none.
 */
export default class SignInRequiredException extends ProductException {
  static status = 401
  static code = 'E_SIGN_IN_REQUIRED'
  static message = 'Sign-in required.'

  readonly #signInScreen?: { passwordResetEmail: boolean; needsSetup: boolean }

  constructor(signInScreen?: { passwordResetEmail: boolean; needsSetup: boolean }) {
    super()
    this.#signInScreen = signInScreen
  }

  protected override details() {
    if (!this.#signInScreen) return {}
    return {
      passwordResetEmail: this.#signInScreen.passwordResetEmail,
      ...(this.#signInScreen.needsSetup ? { needsSetup: true } : {}),
    }
  }
}
