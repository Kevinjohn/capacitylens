/** Stable machine-readable failures shared by server guards and browser recovery. */
export const MASQUERADE_ERROR_CODES = {
  active: 'E_MASQUERADE_ALREADY_ACTIVE',
  readOnly: 'E_MASQUERADE_ACTION_BLOCKED',
  ended: 'E_MASQUERADE_ENDED',
  contextRequired: 'E_MASQUERADE_CONTEXT_REQUIRED',
  contextChanged: 'E_MASQUERADE_CONTEXT_CHANGED',
} as const

/** Union of stable masquerade failure codes. */
export type MasqueradeErrorCode =
  (typeof MASQUERADE_ERROR_CODES)[keyof typeof MASQUERADE_ERROR_CODES]
