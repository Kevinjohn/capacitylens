import EntityWriteException from '#exceptions/entity_write_exception'

/** The import contains record IDs that conflict with existing records. */
export default class ImportIdCollisionException extends EntityWriteException {
  static status = 409
  static code = 'E_IMPORT_ID_COLLISION'
  static message = 'The import contains conflicting record IDs.'
}
