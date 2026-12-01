import string from '@adonisjs/core/helpers/string'
import { BaseMail } from '@adonisjs/mail'

/** Which side of an ownership transfer a notice is for. */
export type OwnershipTransferRecipientRole = 'previousOwner' | 'newOwner'

/** One person an ownership transfer notice names. */
export interface OwnershipTransferPerson {
  email: string | null
  name: string | null
}

/** How a person is named in a notice: their name, else their address. */
function label(person: OwnershipTransferPerson): string {
  const name = person.name?.trim()
  if (name) return name
  return person.email ?? 'another member'
}

/** The notice one Owner receives after an ownership transfer commits. */
export default class OwnershipTransferNotification extends BaseMail {
  readonly recipientRole: OwnershipTransferRecipientRole
  #to: string
  #paragraphs: string[]

  constructor(
    recipientRole: OwnershipTransferRecipientRole,
    to: string,
    companyName: string,
    other: OwnershipTransferPerson
  ) {
    super()
    this.recipientRole = recipientRole
    this.#to = to
    if (recipientRole === 'previousOwner') {
      this.subject = `Ownership of ${companyName} was transferred`
      this.#paragraphs = [
        `Ownership of ${companyName} has been transferred to ${label(other)}.`,
        'Your role in the company is now Admin.',
        'If you did not authorise this change, contact your administrator and change your password immediately.',
      ]
    } else {
      this.subject = `You are now the Owner of ${companyName}`
      this.#paragraphs = [
        `${label(other)} transferred ownership of ${companyName} to you.`,
        'You now have full Owner permissions for the company.',
      ]
    }
  }

  /** Plain text, and HTML with every interpolated value escaped. */
  prepare() {
    this.message
      .to(this.#to)
      .text(this.#paragraphs.join('\n\n'))
      .html(this.#paragraphs.map((text) => `<p>${string.escapeHTML(text)}</p>`).join('\n'))
  }
}
