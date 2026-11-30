import { HttpContext } from '@adonisjs/core/http'
import type { Authenticators } from '@adonisjs/auth/types'

/** The request's two sign-in guards, as `auth` builds them. */
interface SignInGuards {
  session: ReturnType<Authenticators['web']>
  effective: ReturnType<Authenticators['web_effective']>
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    /** The request's sign-in guards, which an action hands to `withActor` in place of `auth`. */
    signIn: SignInGuards
  }
}

/**
 * Adds the HTTP context's `signIn` property, the request boundary where the Account Kit session
 * guard and the Masquerade effective guard are taken from `auth`. Services receive those two
 * handles, never the authenticator.
 */
export default class RequestSignInProvider {
  boot() {
    HttpContext.getter(
      'signIn',
      function (this: HttpContext): SignInGuards {
        return { session: this.auth.use('web'), effective: this.auth.use('web_effective') }
      },
      true
    )
  }
}
