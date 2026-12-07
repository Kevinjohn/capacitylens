import vine from '@vinejs/vine'
import { ROLES, MEMBERSHIP_STATUSES } from '@capacitylens/shared/account/types'
import {
  REQUEST_CONTEXT_FIELDS,
  accountOperationHeaders,
  allowedFields,
  companyIdParam,
  userIdParam,
} from '#validators/request_rules'

const companyParams = () => vine.object({ companyId: companyIdParam() })
const memberParams = () => vine.object({ companyId: companyIdParam(), userId: userIdParam() })

/**
 * The member directory's page and search fields, shared by the members list and the Team & access
 * read. A query string carries strings, so the page numbers are converted rather than strict.
 */
export const memberDirectoryQueryFields = () => ({
  // SQLite's LIKE ends a pattern at NUL, so a search holding one would match every member; no
  // control character belongs in a name or email search.
  search: vine
    .string()
    .trim()
    .maxLength(200)
    .regex(/^\P{Cc}*$/u)
    .optional(),
  activePage: vine.number().min(1).max(100_000).withoutDecimals().optional(),
  inactivePage: vine.number().min(1).max(100_000).withoutDecimals().optional(),
})

/** Validates the company and the directory page and search on the members list. */
export const listMembersValidator = vine.create({
  ...memberDirectoryQueryFields(),
  params: companyParams(),
})

export const updateMemberTrackingValidator = vine.create(
  vine
    .object({ enabled: vine.boolean({ strict: true }), params: companyParams() })
    .use(allowedFields({ fields: ['enabled', ...REQUEST_CONTEXT_FIELDS] }))
)

export const changeRoleValidator = vine.create(
  vine
    .object({ role: vine.enum(ROLES), params: memberParams(), headers: accountOperationHeaders() })
    .use(allowedFields({ fields: ['role', ...REQUEST_CONTEXT_FIELDS] }))
)

export const changeStatusValidator = vine.create(
  vine
    .object({
      status: vine.enum(MEMBERSHIP_STATUSES),
      params: memberParams(),
      headers: accountOperationHeaders(),
    })
    .use(allowedFields({ fields: ['status', ...REQUEST_CONTEXT_FIELDS] }))
)

export const revokeMemberSessionsValidator = vine.create(
  vine
    .object({ params: memberParams(), headers: accountOperationHeaders() })
    .use(allowedFields({ fields: [...REQUEST_CONTEXT_FIELDS] }))
)
