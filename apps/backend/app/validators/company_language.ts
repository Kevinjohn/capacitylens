import vine from '@vinejs/vine'
import { SUPPORTED_LANGUAGES } from '@capacitylens/shared/types/entities'
import { REQUEST_CONTEXT_FIELDS, allowedFields, companyIdParam } from '#validators/request_rules'

export const updateCompanyLanguageValidator = vine.create(
  vine
    .object({
      language: vine.enum(SUPPORTED_LANGUAGES),
      confirmationId: vine.string(),
      params: vine.object({ companyId: companyIdParam() }),
    })
    .use(allowedFields({ fields: ['language', 'confirmationId', ...REQUEST_CONTEXT_FIELDS] }))
)
