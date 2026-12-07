import vine from '@vinejs/vine'
import { companyIdParam } from '#validators/request_rules'

/** Validates the company identifier on the combined Team & access read. */
export const showTeamValidator = vine.create({
  params: vine.object({ companyId: companyIdParam() }),
})
