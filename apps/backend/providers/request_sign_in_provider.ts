import { HttpContext } from '@adonisjs/core/http'
import type { RequestSignIn } from '#services/auth/current_actor_service'

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    /** The request's sign-in guards, which an action hands to `withActor` in place of `auth`. */
    signIn: RequestSignIn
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
      function (this: HttpContext): RequestSignIn {
        return { session: this.auth.use('web'), effective: this.auth.use('web_effective') }
      },
      true
    )
  }
}
