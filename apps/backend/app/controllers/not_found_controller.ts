import NotFoundException from '#exceptions/not_found_exception'

/** Answers an API path that no route matches. */
export default class NotFoundController {
  handle() {
    throw new NotFoundException('Not found')
  }
}
