import { readActiveDateLocale } from '@/i18n'

const formatters = new Map<string, Intl.DateTimeFormat>()

/** Formats one calendar field on the local Date produced by parseDate, using the active locale. */
export function formatCalendarField(
  date: Date,
  field: 'day' | 'month' | 'weekday',
  width: 'numeric' | 'short' | 'long'
): string {
  const locale = readActiveDateLocale()
  const key = `${locale}:${field}:${width}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { [field]: width })
    formatters.set(key, formatter)
  }
  const value = formatter.format(date)
  // Preserve the established company-calendar abbreviation; ICU spells September "Sept" in en-GB.
  return locale === 'en-GB' && field === 'month' && width === 'short' && value === 'Sept'
    ? 'Sep'
    : value
}

/** English ordinal dates are part of the company date-style contract. */
export function formatCalendarOrdinal(date: Date): string {
  const day = date.getDate()
  const locale = readActiveDateLocale()
  const value = formatCalendarField(date, 'day', 'numeric')
  if (locale.startsWith('en')) {
    const suffix =
      day % 100 >= 11 && day % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][day % 10] ?? 'th')
    return `${value}${suffix}`
  }
  return locale.startsWith('fr') && day === 1 ? `${value}er` : value
}
