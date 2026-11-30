import InvalidLinkException from '#exceptions/invalid_link_exception'

/** An invitation link that names no open invitation: the same code and sentence, answered 404. */
export default class UnknownInvitationLinkException extends InvalidLinkException {
  static status = 404
}
