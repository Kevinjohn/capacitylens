import vine, { SimpleErrorReporter, errors } from '@vinejs/vine'
import { MAX_NAME_LENGTH, parseUserName } from '@capacitylens/shared/lib/strings'
import { SUPPORTED_LANGUAGES } from '@capacitylens/shared/types/entities'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import { REQUEST_CONTEXT_FIELDS, allowedFields, isSupplied } from '#validators/request_rules'

export const firstCompanySetupMessage = `Enter a company name of up to ${MAX_NAME_LENGTH} characters without unsupported characters, a Sunday or Monday week start, a supported time zone, and a supported language.`

/** The rule name the setup rules report under; see {@link FirstCompanySetupErrorReporter}. */
const SETUP_RULE = 'firstCompanySetup'

/**
 * The same name rule as every later company-settings write, so the stored name can be re-saved.
 * The validated name is the canonical one.
 */
const companyName = vine.createRule((value, _options, field) => {
  const name = parseUserName(value)
  if (name === null) field.report(firstCompanySetupMessage, SETUP_RULE, field)
  else field.mutate(name, field)
})

/** A zone the server supports itself, so it never falls back to its own zone. */
const supportedTimeZone = vine.createRule((value, _options, field) => {
  if (typeof value === 'string' && value.length <= 128 && !/^[+-]/.test(value)) {
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: value })
      return
    } catch {
      // Reported below.
    }
  }
  field.report(firstCompanySetupMessage, SETUP_RULE, field)
})

/**
 * A malformed body answers as any request validation failure does, with its field errors. A body
 * whose only failures are the setup rules answers 422 `E_VALIDATION_REFUSAL` with the one setup
 * sentence, which the setup screen shows as it is. Vine throws what `createError` returns, and its
 * type admits only a validation error, so the refusal is thrown from here instead.
 */
class FirstCompanySetupErrorReporter extends SimpleErrorReporter {
  createError() {
    const malformed = this.errors.filter((error) => error.rule !== SETUP_RULE)
    if (malformed.length === 0) throw new ValidationRefusalException(firstCompanySetupMessage)
    return new errors.E_VALIDATION_ERROR(malformed)
  }
}

/**
 * The calendar and language fields are additive: a name-only body keeps the installation defaults,
 * but a supplied `null` or unsupported value is refused.
 */
export const createFirstCompanyValidator = vine.create(
  vine
    .object({
      name: vine.string().use(companyName()),
      weekStartsOn: vine
        .enum([0, 1] as const)
        .optional()
        .requiredWhen(isSupplied),
      timeZone: vine.string().optional().requiredWhen(isSupplied).use(supportedTimeZone()),
      language: vine.enum(SUPPORTED_LANGUAGES).optional().requiredWhen(isSupplied),
    })
    .use(
      allowedFields({
        fields: ['name', 'weekStartsOn', 'timeZone', 'language', ...REQUEST_CONTEXT_FIELDS],
      })
    )
)
createFirstCompanyValidator.errorReporter = () => new FirstCompanySetupErrorReporter()
