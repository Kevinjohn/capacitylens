import string from '@adonisjs/core/helpers/string'
import { BaseMail } from '@adonisjs/mail'

/** The notice an account holder receives after their display name changes. */
export default class AccountNameNotification extends BaseMail {
  #to: string
  #paragraphs: string[]

  constructor(to: string, newName: string, previousName: string | null) {
    super()
    this.#to = to
    this.subject = 'Your CapacityLens display name was changed'
    const previous = previousName?.trim()
    this.#paragraphs = [
      previous
        ? `Your CapacityLens display name was changed from ${previous} to ${newName}.`
        : `Your CapacityLens display name was changed to ${newName}.`,
      'If you did not make this change, change your password or contact your administrator immediately.',
    ]
  }

  /** Plain text, and HTML with every interpolated value escaped. */
  prepare() {
    this.message
      .to(this.#to)
      .text(this.#paragraphs.join('\n\n'))
      .html(this.#paragraphs.map((text) => `<p>${string.escapeHTML(text)}</p>`).join('\n'))
  }
}
