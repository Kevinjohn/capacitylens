import { isWeekdaySet } from '@capacitylens/shared/lib/workingWeek'
import { isPresetColor } from '@capacitylens/shared/lib/color'
import {
  getPasswordLengthFailure,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '@capacitylens/shared/domain/password'
import {
  hasDisallowedChars,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  normalizeUserText,
  countUnicodeCharacters,
  parseUserName,
} from '@capacitylens/shared/lib/strings'
import { m } from '@/i18n'

// Share validation copy and resolve it during the call so every form follows the current locale.

type Fail = (field: string, message: string) => void

/** Fewest letters or digits a name may have; spaces, punctuation and symbols do not count. */
export const MIN_NAME_CHARACTERS = 2

function countNameCharacters(value: string): number {
  return value.match(/[\p{L}\p{N}]/gu)?.length ?? 0
}

interface TextOptions {
  /** Field key for fail()/aria wiring. Default 'name'. */
  field?: string
  /** Empty (after trim) fails when true. Default true. */
  required?: boolean
  /** Message used when a required field is empty. Default `m.validation_name_required()`. */
  requiredMessage?: string
  /** Allow newlines (notes). Default false. */
  multiline?: boolean
  /** Max length. Defaults to MAX_NAME_LENGTH (or MAX_NOTE_LENGTH when multiline). */
  maxLength?: number
  /** A non-empty value needs MIN_NAME_CHARACTERS letters or digits. Default false. */
  requireNameCharacters?: boolean
}

/**
 * Validate a user-entered text field: required-ness, no emoji / control / zero-width
 * characters (via the shared denylist), and a length cap. Returns the trimmed value on
 * success ('' for an allowed-empty optional field), or null after calling fail().
 */
export function parseText(value: string, fail: Fail, options: TextOptions = {}): string | null {
  const {
    field = 'name',
    required = true,
    requiredMessage = m.validation_name_required(),
    multiline = false,
    maxLength = multiline ? MAX_NOTE_LENGTH : MAX_NAME_LENGTH,
    requireNameCharacters = false,
  } = options
  const canonical = value.normalize('NFC')
  const trimmed = normalizeUserText(canonical, { multiline })
  if (hasDisallowedChars(canonical, { multiline })) {
    fail(field, m.validation_text_invalid())
    return null
  }
  if (!trimmed) {
    if (required) {
      fail(field, requiredMessage)
      return null
    }
    return ''
  }
  if (countUnicodeCharacters(trimmed) > maxLength) {
    fail(field, m.validation_text_too_long())
    return null
  }
  if (requireNameCharacters && countNameCharacters(trimmed) < MIN_NAME_CHARACTERS) {
    fail(field, m.validation_name_too_short({ min: MIN_NAME_CHARACTERS }))
    return null
  }
  return trimmed
}

/** Require a clean name with at least MIN_NAME_CHARACTERS letters or digits. Returns the trimmed value, or null after fail(). */
export function parseName(value: string, fail: Fail, field = 'name'): string | null {
  return parseText(value, fail, { field, required: true, requireNameCharacters: true })
}

/**
 * Resolves the message for a person or company name that `parseUserName` refuses, or null when it
 * accepts the name. Unlike `parseText`, a name that is both too long and holds disallowed
 * characters reports its length.
 */
export function resolveNameFailureMessage(
  name: string,
  requiredMessage: string = m.validation_name_required()
): string | null {
  if (parseUserName(name) !== null) return null
  if (!name.trim()) return requiredMessage
  if (countUnicodeCharacters(normalizeUserText(name)) > MAX_NAME_LENGTH) {
    return m.validation_text_too_long()
  }
  return m.validation_text_invalid()
}

/** Resolves the message for a new password of the wrong length, or null when the length is allowed. */
export function resolvePasswordLengthMessage(password: string): string | null {
  const lengthFailure = getPasswordLengthFailure(password)
  if (lengthFailure === 'too-short') return m.reset_err_short({ min: MIN_PASSWORD_LENGTH })
  if (lengthFailure === 'too-long') return m.reset_err_long({ max: MAX_PASSWORD_LENGTH })
  return null
}

/** Require a preset colour. Returns true if valid, else calls fail() and returns false. */
export function validatePresetColor(value: string, fail: Fail, field = 'color'): boolean {
  if (!isPresetColor(value)) {
    fail(field, m.validation_hex_invalid())
    return false
  }
  return true
}

/** Rejects empty or invalid resource working-day sets and reports the field error. Store and server write boundaries independently enforce the same non-empty rule. */
export function validateWorkingDays(days: number[], fail: Fail, field = 'workingDays'): boolean {
  // The shared predicate validates weekday shape; this form additionally requires a non-empty resource working week.
  if (!isWeekdaySet(days) || days.length === 0) {
    fail(field, m.validation_working_days_required())
    return false
  }
  return true
}
