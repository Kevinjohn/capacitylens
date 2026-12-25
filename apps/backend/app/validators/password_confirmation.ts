import vine from '@vinejs/vine'
import { SUPPORTED_LANGUAGES } from '@capacitylens/shared/types/entities'
import { allowedFields } from '#validators/request_rules'

/**
 * Each action names its own intent. An import names the digest its preview returned, not the
 * document, so the confirmation request stays small; the import route checks the document against it.
 */
export const confirmPasswordValidator = vine.create(
  vine
    .object({
      companyId: vine.string().minLength(1),
      password: vine.string(),
    })
    .merge(
      vine.group([
        vine.group.if((data) => data.action === 'transfer-ownership', {
          action: vine.literal('transfer-ownership'),
          intent: vine
            .object({ toUserId: vine.string().minLength(1) })
            .use(allowedFields({ fields: ['toUserId'] })),
        }),
        vine.group.if((data) => data.action === 'import', {
          action: vine.literal('import'),
          intent: vine
            .object({
              baseRevision: vine
                .number({ strict: true })
                .withoutDecimals()
                .min(0)
                .max(Number.MAX_SAFE_INTEGER),
              documentDigest: vine.string().regex(/^[0-9a-f]{64}$/),
            })
            .use(allowedFields({ fields: ['baseRevision', 'documentDigest'] })),
        }),
        vine.group.if((data) => data.action === 'change-language', {
          action: vine.literal('change-language'),
          intent: vine
            .object({ language: vine.enum(SUPPORTED_LANGUAGES) })
            .use(allowedFields({ fields: ['language'] })),
        }),
        vine.group.else({
          action: vine.literal('anonymise'),
          intent: vine.object({}).use(allowedFields({ fields: [] })),
        }),
      ])
    )
    .use(allowedFields({ fields: ['action', 'companyId', 'intent', 'password'] }))
)
