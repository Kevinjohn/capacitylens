import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { SessionService } from '#services/auth/session_service'
import { signInValidator } from '#validators/session'
import { requestData } from '#validators/request_rules'

/** The caller's sign-in: who is signed in, signing in with a password, and signing out. */
@inject()
export default class SessionController {
  #sessions: SessionService

  constructor(sessions: SessionService) {
    this.#sessions = sessions
  }

  /**
   * The signed-in identity and what it may reach: a confirmed address, admission, company setup
   * and membership decide between the limited screens and the schedule.
   */
  async show({ signIn, serialize }: HttpContext) {
    return serialize(await this.#sessions.readSession(signIn))
  }

  async store({ signIn, request, logger, serialize }: HttpContext) {
    const body = await request.validateUsing(signInValidator, {
      data: requestData(request, request.body()),
    })
    const user = await this.#sessions.signIn(signIn, logger, {
      email: body.email,
      password: body.password,
      clientAddress: request.ip(),
      userAgent: body.headers['user-agent'],
    })
    return serialize({ user })
  }

  /** Ends this sign-in while leaving the identity-wide view active in its other sessions. */
  async destroy({ signIn, session, serialize }: HttpContext) {
    await this.#sessions.signOut(signIn, session.get(signIn.session.sessionKeyName))
    return serialize({ ok: true })
  }
}
