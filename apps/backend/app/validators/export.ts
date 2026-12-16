import vine from '@vinejs/vine'
import { companyIdParam } from '#validators/request_rules'

/** The company export names its company in the route. */
export const showCompanyExportValidator = vine.create({
  params: vine.object({ companyId: companyIdParam() }),
})
