import vine from '@vinejs/vine'
import { memberDirectoryQueryFields } from '#validators/member'
import { companyIdParam } from '#validators/request_rules'

/** Validates the company identifier and the member page and search on the Team & access read. */
export const showTeamValidator = vine.create({
  ...memberDirectoryQueryFields(),
  params: vine.object({ companyId: companyIdParam() }),
})
