import vine from '@vinejs/vine'
import { REQUEST_CONTEXT_FIELDS, allowedFields, displayName } from '#validators/request_rules'

export const deleteAccountValidator = vine.create(
  vine
    .object({ currentPassword: vine.string() })
    .use(allowedFields({ fields: ['currentPassword'] }))
)

export const updateAccountValidator = vine.create(
  vine
    .object({
      name: vine.string().use(displayName()),
    })
    .use(allowedFields({ fields: ['name', ...REQUEST_CONTEXT_FIELDS] }))
)
