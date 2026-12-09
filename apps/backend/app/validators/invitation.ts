import vine from '@vinejs/vine'
import { normalizeAccountEmail } from '@capacitylens/shared/account/validation'
import { INVITABLE_ROLES } from '#services/account_kit/admission_rule_service'
import {
  REQUEST_CONTEXT_FIELDS,
  accountEmail,
  allowedFields,
  companyIdParam,
  displayName,
  listPage,
  listSearch,
  passwordLength,
  positiveIdParam,
  bearerToken,
  userAgentHeaders,
} from '#validators/request_rules'

const invitationParams = () => ({
  params: vine.object({ companyId: companyIdParam(), id: positiveIdParam() }),
})

export const createInvitationValidator = vine.create(
  vine
    .object({
      role: vine.enum(INVITABLE_ROLES),
      email: vine.string().use(accountEmail()).transform(normalizeAccountEmail),
      companyId: vine.string().minLength(1),
    })
    .use(allowedFields({ fields: ['companyId', 'role', 'email', ...REQUEST_CONTEXT_FIELDS] }))
)

export const acceptInvitationSignUpValidator = vine.create(
  vine
    .object({
      name: vine.string().use(displayName()),
      password: vine.string().use(passwordLength()),
      token: vine.string().use(bearerToken()),
      headers: userAgentHeaders(),
    })
    .use(allowedFields({ fields: ['token', 'name', 'password', ...REQUEST_CONTEXT_FIELDS] }))
)

/** What an invitation link offers. */
export const showInvitationLinkValidator = vine.create(
  vine.object({ token: vine.string().use(bearerToken()) }).use(allowedFields({ fields: ['token'] }))
)

/** Validates the company and the open invitations' page and email search. */
export const listInvitationsValidator = vine.create({
  search: listSearch(),
  page: listPage(),
  params: vine.object({ companyId: companyIdParam() }),
})

export const resendInvitationValidator = vine.create(invitationParams())

export const revokeInvitationValidator = vine.create(invitationParams())
