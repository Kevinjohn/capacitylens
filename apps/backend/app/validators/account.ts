import vine from '@vinejs/vine'
import { parseUserName } from '@capacitylens/shared/lib/strings'
import { REQUEST_CONTEXT_FIELDS, allowedFields } from '#validators/request_rules'

/**
 * The same display-name rule as the edit-name form, so client and server agree on canonical text
 * and character hygiene. The validated name is the canonical one.
 */
const accountDisplayName = vine.createRule((value, _options, field) => {
  const name = parseUserName(value)
  if (name === null) field.report('Invalid name.', 'accountDisplayName', field)
  else field.mutate(name, field)
})

export const deleteAccountValidator = vine.create(
  vine
    .object({ currentPassword: vine.string() })
    .use(allowedFields({ fields: ['currentPassword'] }))
)

export const updateAccountValidator = vine.create(
  vine
    .object({
      name: vine.string().use(accountDisplayName()),
    })
    .use(allowedFields({ fields: ['name', ...REQUEST_CONTEXT_FIELDS] }))
)
