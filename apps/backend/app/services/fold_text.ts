/** The name of the SQL function that applies {@link foldText} on each database connection. */
export const FOLD_TEXT_SQL_FUNCTION = 'fold_text'

/**
 * Text with accents removed and letters lower-cased, so `Élodie` and `elodie` compare equal.
 *
 * @remarks SQLite's `lower()` and `LIKE` fold ASCII letters only; searches and name orders fold
 * both sides with this one function, in SQL through {@link FOLD_TEXT_SQL_FUNCTION} and in code.
 */
export function foldText(text: string): string {
  return text.normalize('NFKD').replaceAll(/\p{M}/gu, '').toLowerCase()
}
