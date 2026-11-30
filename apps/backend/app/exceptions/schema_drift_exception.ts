import { Exception } from '@adonisjs/core/exceptions'

/**
 * The database has not recorded every migration this build ships. It stops the server at start-up
 * and fails readiness; its message names only migration files, never a database path.
 */
export default class SchemaDriftException extends Exception {
  static status = 500

  constructor(detail: string) {
    super(`Database schema drift: ${detail}`)
  }
}
