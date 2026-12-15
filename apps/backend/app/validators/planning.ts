import vine from '@vinejs/vine'
import { allocationIntent } from '#validators/planning/allocation'
import { catalogueIntent } from '#validators/planning/catalogue'
import { closureIntent } from '#validators/planning/closure'
import { meta, hasOperationPrefix } from '#validators/planning/fields'
import { resourceIntent } from '#validators/planning/resource'
import { settingsIntent } from '#validators/planning/settings'
import { timeOffIntent } from '#validators/planning/time_off'
import { companyIdParam } from '#validators/request_rules'

const planningIntent = vine.union([
  vine.union.if((value) => hasOperationPrefix(value, 'allocation.'), allocationIntent),
  vine.union.if((value) => hasOperationPrefix(value, 'catalogue.'), catalogueIntent),
  vine.union.if((value) => hasOperationPrefix(value, 'resource.'), resourceIntent),
  vine.union.if((value) => hasOperationPrefix(value, 'timeOff.'), timeOffIntent),
  vine.union.if((value) => hasOperationPrefix(value, 'closure.'), closureIntent),
  vine.union.else(settingsIntent),
])

/** The planning read's query: the revision the reader already holds. The query carries strings, so
 * `ifRevision` is converted rather than strict. Other fields are ignored. */
export const planningReadValidator = vine.create({
  ifRevision: vine.number().min(0).withoutDecimals().optional(),
  params: vine.object({ companyId: companyIdParam() }),
})

/** The planning archive recovery read names only its company, in the route. */
export const planningArchiveValidator = vine.create({
  params: vine.object({ companyId: companyIdParam() }),
})

/** The planning revision event stream names only its company, in the route. */
export const planningEventsValidator = vine.create({
  params: vine.object({ companyId: companyIdParam() }),
})

/**
 * Validate a planning intent. Company scope and authorization come from the authenticated server
 * context; IDs and supplied fields never confer permission. Allocation updates represent move,
 * resize and reassignment in one patch. Vine strips unknown/server-owned fields. This is input
 * validation only; the write transaction owns authorization and integrity.
 */
export const planningMutationValidator = vine.create({
  ...meta(),
  intent: planningIntent,
  params: vine.object({ companyId: companyIdParam() }),
})
