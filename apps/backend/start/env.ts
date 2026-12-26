import { randomBytes } from 'node:crypto'
import { isIP } from 'node:net'
import { Env } from '@adonisjs/core/env'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
  type SupportedLanguage,
} from '@capacitylens/shared/types/entities'
import proxyAddr from 'proxy-addr'
import { isWarmupMode } from '#start/warmup_mode'
const optional = Env.schema.string.optional()
const optionalBoolean = Env.schema.boolean.optional()
// Keep the caller's string contract while rejecting malformed supplied operator values.
function createOptionalIntegerValidator(maximum: number, minimum = 1): OptionalStringValidator {
  return (key, value) => {
    if (value === undefined || value === '') return undefined
    if (
      !/^\d+$/.test(value) ||
      !Number.isSafeInteger(Number(value)) ||
      Number(value) < minimum ||
      Number(value) > maximum
    ) {
      throw new Error(`${key} must be an integer from ${minimum} to ${maximum}`)
    }
    return value
  }
}

/**
 * An optional whole number from `minimum` to `maximum`, parsed once by `Env.schema.number`. Any
 * other supplied text, such as `1e3`, `12.5` or ` 100 `, stops the server at start-up.
 */
function createOptionalWholeNumberValidator(
  maximum: number,
  minimum: number
): OptionalNumberValidator {
  const parseNumber = Env.schema.number.optional()
  return (key, value) => {
    const refusal = `${key} must be an integer from ${minimum} to ${maximum}`
    if (value !== undefined && value !== '' && !/^\d+$/.test(value)) throw new Error(refusal)
    const number = parseNumber(key, value)
    if (
      number !== undefined &&
      (!Number.isSafeInteger(number) || number < minimum || number > maximum)
    ) {
      throw new Error(refusal)
    }
    return number
  }
}

/** An optional calendar date, checked when the server starts rather than on the first read. */
const parseOptionalISODate: OptionalStringValidator = (key, value) => {
  if (value === undefined || value === '') return undefined
  if (!isValidISODate(value)) throw new Error(`${key} must be a calendar date (YYYY-MM-DD)`)
  return value
}

/**
 * An optional `'0'` or `'1'` switch. `Env.schema.enum.optional(['0', '1'])` cannot be used here
 * because `@poppinss/validator-lite` coerces `'0'`/`'1'` to booleans before checking string choices.
 */
const parseOptionalBinaryFlag: (key: string, value?: string) => '0' | '1' | undefined = (
  key,
  value
) => {
  if (value === undefined || value === '') return undefined
  if (value === '0' || value === '1') return value
  throw new Error(`${key} must be 0 or 1`)
}

type StringValidator = ReturnType<typeof Env.schema.string>
type NumberValidator = ReturnType<typeof Env.schema.number>
type SecretValidator = ReturnType<typeof Env.schema.secret>
type OptionalStringValidator = ReturnType<typeof Env.schema.string.optional>
type OptionalNumberValidator = ReturnType<typeof Env.schema.number.optional>
type OptionalBooleanValidator = ReturnType<typeof Env.schema.boolean.optional>
type OptionalSecretValidator = ReturnType<typeof Env.schema.secret.optional>
type EnumValidator<Value extends string> = ReturnType<typeof Env.schema.enum<Value>>
type ProxyTrustValidator = (
  key: string,
  value?: string
) => 'off' | 'loopback' | 'private' | string[]
type DefaultLanguageValidator = (key: string, value?: string) => SupportedLanguage

/**
 * The installation's starting UI language. Unset or empty defaults to `DEFAULT_LANGUAGE` rather
 * than undefined, because `env.get` would fall back to the raw text for undefined. Any other value
 * outside `SUPPORTED_LANGUAGES` stops the server at start-up.
 */
const parseDefaultLanguage: DefaultLanguageValidator = (key, value) => {
  if (value === undefined || value === '') return DEFAULT_LANGUAGE
  if (isSupportedLanguage(value)) return value
  throw new Error(`${key} must be one of: ${SUPPORTED_LANGUAGES.join(', ')}`)
}

/**
 * True keeps loopback-only trust, `private` also trusts private-network peers, and a
 * comma-separated list of IP addresses and CIDR ranges trusts exactly those peers. Unset is `off`
 * rather than undefined, because `env.get` would fall back to the raw text for undefined.
 */
const parseProxyTrust: ProxyTrustValidator = (key, value) => {
  if (value === undefined || value === '' || value === 'false' || value === '0') return 'off'
  if (value === 'true' || value === '1') return 'loopback'
  if (value === 'private') return 'private'
  const refusal = `${key} must be true, false, 1, 0, private or a comma-separated list of IP addresses and CIDR ranges`
  const addresses = value.split(',').map((entry) => entry.trim())
  // proxy-addr also accepts range names such as `uniquelocal`, dotted netmasks and IPv6 zone
  // identifiers, and matches a zoned address on every interface; only a literal address with an
  // optional decimal prefix is accepted, so trust never reaches beyond what was written.
  const isLiteralRange = (entry: string) =>
    /^[^/%]+(\/\d+)?$/.test(entry) && isIP(entry.replace(/\/.*$/, '')) !== 0
  if (!addresses.every(isLiteralRange)) throw new Error(refusal)
  try {
    proxyAddr.compile(addresses)
  } catch (error) {
    // proxy-addr's message names the malformed prefix; it stays attached as the cause.
    throw new Error(refusal, { cause: error })
  }
  return addresses
}

type OptionalStringKey =
  | 'APP_NAME'
  | 'CAPACITYLENS_ALLOWED_EMAIL_DOMAINS'
  | 'CAPACITYLENS_BACKUP_DIR'
  | 'CAPACITYLENS_CORS_ORIGIN'
  | 'CAPACITYLENS_DB'
  | 'CAPACITYLENS_DEV_WEB_ORIGINS'
  | 'CAPACITYLENS_FIXED_TODAY'
  | 'CAPACITYLENS_MAIL_FROM'
  | 'CAPACITYLENS_MAIL_HOST'
  | 'CAPACITYLENS_MAIL_PORT'
  | 'CAPACITYLENS_MAIL_USER'
  | 'CAPACITYLENS_PUBLIC_URL'
  | 'CAPACITYLENS_TEST_HTTP_PORT'

type OptionalBooleanKey =
  'CAPACITYLENS_ALLOW_OPEN_SIGN_UP' | 'CAPACITYLENS_ALLOW_RESET' | 'CAPACITYLENS_CREATE_ADMIN_ADMIN'

type CapacityLensEnvironmentSchema = {
  NODE_ENV: EnumValidator<'development' | 'production' | 'test'>
  PORT: NumberValidator
  HOST: StringValidator
  LOG_LEVEL: EnumValidator<'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal' | 'silent'>
  APP_KEY: SecretValidator
  APP_URL: StringValidator
  CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: OptionalSecretValidator
  CAPACITYLENS_DEFAULT_LANGUAGE: DefaultLanguageValidator
  CAPACITYLENS_LOG: typeof parseOptionalBinaryFlag
  CAPACITYLENS_MAIL_PASSWORD: OptionalSecretValidator
  CAPACITYLENS_TRUST_PROXY_HEADERS: ProxyTrustValidator
  CAPACITYLENS_BACKUP_KEEP: OptionalNumberValidator
  CAPACITYLENS_RATE_LIMIT: OptionalNumberValidator
} & { [Key in OptionalStringKey]: OptionalStringValidator } & {
  [Key in OptionalBooleanKey]: OptionalBooleanValidator
}

/** Validate operator values while leaving compound rules to their owning configuration. */
export const envSchema: CapacityLensEnvironmentSchema = {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.enum([
    'trace',
    'debug',
    'info',
    'warn',
    'error',
    'fatal',
    'silent',
  ] as const),
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),
  APP_NAME: optional,
  CAPACITYLENS_ALLOW_OPEN_SIGN_UP: optionalBoolean,
  CAPACITYLENS_ALLOW_RESET: optionalBoolean,
  // Admission owns the domain-list rules; CORS owns its explicit origin-list validation.
  CAPACITYLENS_ALLOWED_EMAIL_DOMAINS: optional,
  CAPACITYLENS_BACKUP_DIR: optional,
  // Completed backups to keep; unset keeps 48.
  CAPACITYLENS_BACKUP_KEEP: createOptionalWholeNumberValidator(10_000, 1),
  CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: Env.schema.secret.optional(),
  CAPACITYLENS_CORS_ORIGIN: optional,
  CAPACITYLENS_CREATE_ADMIN_ADMIN: optionalBoolean,
  CAPACITYLENS_DB: optional,
  CAPACITYLENS_DEFAULT_LANGUAGE: parseDefaultLanguage,
  // Set by scripts/dev/dev-fullstack.mjs to its port lane's Vite origins; ignored outside development.
  CAPACITYLENS_DEV_WEB_ORIGINS: optional,
  // Set by scripts/e2e_server.mjs so the server's today matches the browser tests' frozen date.
  CAPACITYLENS_FIXED_TODAY: parseOptionalISODate,
  CAPACITYLENS_LOG: parseOptionalBinaryFlag,
  CAPACITYLENS_MAIL_FROM: Env.schema.string.optional({ format: 'email' }),
  CAPACITYLENS_MAIL_HOST: Env.schema.string.optional({ format: 'host' }),
  CAPACITYLENS_MAIL_PASSWORD: Env.schema.secret.optional(),
  CAPACITYLENS_MAIL_PORT: createOptionalIntegerValidator(65535),
  CAPACITYLENS_MAIL_USER: optional,
  CAPACITYLENS_PUBLIC_URL: optional,
  CAPACITYLENS_RATE_LIMIT: createOptionalWholeNumberValidator(1_000_000, 0),
  CAPACITYLENS_TEST_HTTP_PORT: createOptionalIntegerValidator(65535),
  CAPACITYLENS_TRUST_PROXY_HEADERS: parseProxyTrust,
}

type CapacityLensEnvironment = Awaited<ReturnType<typeof Env.create<typeof envSchema>>>

/** The settings a production server refuses, read from the validated environment. */
export interface ProductionPosture {
  allowReset?: boolean
  createAdmin?: boolean
  bootstrapPassword?: string
  rateLimit?: number
  fixedToday?: string
}

/**
 * Refuses settings that are safe only on a development or test server: the development bootstrap
 * credentials, the database reset, a pinned date and an API without a request limit.
 */
export function assertProductionPosture(options: ProductionPosture) {
  if (options.createAdmin || options.bootstrapPassword) {
    throw new Error('Development bootstrap credentials are forbidden in production')
  }
  if (
    options.rateLimit !== undefined &&
    (!Number.isSafeInteger(options.rateLimit) ||
      options.rateLimit < 1 ||
      options.rateLimit > 1_000_000)
  ) {
    throw new Error('CAPACITYLENS_RATE_LIMIT must be an integer from 1 to 1,000,000 in production')
  }
  if (options.allowReset) throw new Error('CAPACITYLENS_ALLOW_RESET is forbidden in production')
  if (options.fixedToday) throw new Error('CAPACITYLENS_FIXED_TODAY is forbidden in production')
}

// Codegen warms up the router to emit static route types and never starts the server.
if (isWarmupMode()) {
  const setWarmupDefault = (key: string, value: string) => {
    const current = process.env[key]
    if (current === undefined || current === '') process.env[key] = value
  }
  setWarmupDefault('NODE_ENV', 'development')
  setWarmupDefault('HOST', '127.0.0.1')
  setWarmupDefault('PORT', '0')
  setWarmupDefault('LOG_LEVEL', 'silent')
  setWarmupDefault('APP_KEY', randomBytes(24).toString('base64url'))
  setWarmupDefault(
    'APP_URL',
    process.env.NODE_ENV === 'production' ? 'https://127.0.0.1' : 'http://127.0.0.1'
  )
}

const env: CapacityLensEnvironment = await Env.create(new URL('../', import.meta.url), envSchema)

if (env.get('NODE_ENV') === 'production') {
  assertProductionPosture({
    allowReset: env.get('CAPACITYLENS_ALLOW_RESET'),
    createAdmin: env.get('CAPACITYLENS_CREATE_ADMIN_ADMIN'),
    bootstrapPassword: env.get('CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD')?.release(),
    rateLimit: env.get('CAPACITYLENS_RATE_LIMIT'),
    fixedToday: env.get('CAPACITYLENS_FIXED_TODAY'),
  })
}

export default env
