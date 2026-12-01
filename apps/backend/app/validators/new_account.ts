import vine from '@vinejs/vine'
import { normalizeAccountEmail } from '@capacitylens/shared/account/validation'
import {
  REQUEST_CONTEXT_FIELDS,
  accountEmail,
  allowedFields,
  displayName,
  userAgentHeaders,
} from '#validators/request_rules'

/**
 * Open sign-up takes only the address and display name; the password is chosen once, on the
 * address confirmation page. Display-name code points match the established boundaries.
 */
export const signUpValidator = vine.create(
  vine
    .object({
      email: vine.string().use(accountEmail()).transform(normalizeAccountEmail),
      name: vine
        .string()
        .use(displayName())
        .transform((value) => value.trim()),
      headers: userAgentHeaders(),
    })
    .use(allowedFields({ fields: ['email', 'name', ...REQUEST_CONTEXT_FIELDS] }))
)
