/** One entry of an API error body. */
export type ErrorEntry = { code: string; message: string } & Record<string, unknown>

/** The first entry of an error answer's `{ errors: [...] }` body. */
export const firstError = (response: { body(): unknown }): ErrorEntry =>
  (response.body() as { errors: ErrorEntry[] }).errors[0]!

/** The one error body with a single entry, as a test expects it. */
export const errorBody = (
  code: string,
  message: string,
  details: Record<string, unknown> = {}
) => ({ errors: [{ code, message, ...details }] })
