import vine from '@vinejs/vine'
import { companyIdParam } from '#validators/request_rules'

/** Validates the route scope and bounded opaque continuation cursor. */
export const listAuditEventsValidator = vine.create({
  params: vine.object({ companyId: companyIdParam() }),
  cursor: vine.string().maxLength(512).optional(),
})
