import { Exception } from '@adonisjs/core/exceptions'

/**
 * A condition the server itself guarantees did not hold; the sentence names which. It is not a
 * product exception, so the exception handler answers it as an unexpected 500 and the log keeps
 * only its class, frames and causes.
 */
export default class InvariantViolationException extends Exception {
  static status = 500

  constructor(message: string) {
    super(message)
  }
}
