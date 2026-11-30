import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * A product exception carries its own status, code and a message that is safe to send and to log.
 * It answers for itself with the API's one error body, `{ errors: [{ code, message }] }`: the
 * framework's exception handler calls `handle` on a thrown exception that has one, so no central
 * table lists product exceptions.
 */
export default class ProductException extends Exception {
  declare readonly code: string

  /** Fields a subclass adds to its error entry beside the code and the message. */
  protected details(): Record<string, unknown> {
    return {}
  }

  /** The response body: one entry with the code, the message and the subclass's fields. */
  body(): Record<string, unknown> {
    return { errors: [{ code: this.code, message: this.message, ...this.details() }] }
  }

  async handle(error: this, ctx: HttpContext) {
    ctx.response.status(error.status).send(error.body())
  }
}
