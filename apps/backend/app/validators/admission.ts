import vine from '@vinejs/vine'
import { userIdParam } from '#validators/request_rules'

/** Unknown query fields remain ignored; cursor is opaque and may be empty. */
export const admissionQueryValidator = vine.create({
  status: vine.enum(['pending', 'approved', 'rejected', 'revoked']).optional(),
  // Control characters, such as a tab in pasted text, are searched as spaces.
  search: vine
    .string()
    .maxLength(200)
    .transform((value) => value.replaceAll(/\p{Cc}+/gu, ' ').trim())
    .optional(),
  cursor: vine
    .string()
    .use(
      vine.createRule((value, _options, field) => {
        if (typeof value === 'string' && value.length > 512) {
          field.report('Invalid cursor.', 'cursorLength', field)
        }
      })()
    )
    .optional(),
})

/**
 * An admission decision names the account in its route and the decision in its body. Approval is
 * for joining: there is no withdrawal, because Suspend is the one way to cut off a member.
 */
export const decideAdmissionValidator = vine.create({
  decision: vine.enum(['approve', 'reject']),
  params: vine.object({ userId: userIdParam() }),
})
