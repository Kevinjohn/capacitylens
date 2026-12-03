import vine from '@vinejs/vine'
import { companyIdParam } from '#validators/request_rules'

export const updateProductOrientationValidator = vine.create({
  dismissed: vine.literal(true),
  params: vine.object({ companyId: companyIdParam() }),
})
