/** The single neutral grey, the bar/colour fallback and the colour of external-party
 * identity (avatar, swatch, band, bars). Re-exported app-side as `NEUTRAL_COLOR` from
 * src/lib/palette so both sides share one definition. */
export const NEUTRAL_COLOR = '#9ca3af'
/** Canonical user-selectable colour palette. Persisted user colours must belong to this set.
 * `NEUTRAL_COLOR` (external resources) and the Internal-client colour are deliberate system
 * exceptions and are therefore not included here. */
export const PRESET_COLORS = Object.freeze([
  '#f5bcbc',
  '#f7caba',
  '#f9d9b8',
  '#f9e6b8',
  '#f9f1b8',
  '#d9f2c0',
  '#c2f0d1',
  '#c0edf2',
  '#bed4f4',
  '#ccc0f2',
  '#e0c2f0',
  '#f4bedd',
  '#d8b397',
  '#eb7272',
  '#ef906e',
  '#f3ae6a',
  '#f3ca6a',
  '#f3e16a',
  '#aee37a',
  '#7edf9e',
  '#7adae3',
  '#76a5e7',
  '#947ae3',
  '#be7edf',
  '#e776b8',
  '#c38c61',
  '#e02727',
  '#e65621',
  '#ed841b',
  '#edae1b',
  '#edd11b',
  '#84d434',
  '#3ace6b',
  '#34c7d4',
  '#2d75da',
  '#5c34d4',
  '#9c3ace',
  '#da2d92',
  '#9e663c',
  '#9c1616',
  '#a13812',
  '#a5590d',
  '#a5780d',
  '#a5910d',
  '#59931f',
  '#248f47',
  '#1f8a93',
  '#1b4f98',
  '#3c1f93',
  '#6b248f',
  '#981b64',
  '#684327',
] as const)
const PRESET_COLOR_SET = new Set<string>(PRESET_COLORS)

/** True when the value is one of the preset swatches, ignoring case and surrounding space. Pure. */
export function isPresetColor(value: unknown): value is string {
  return typeof value === 'string' && PRESET_COLOR_SET.has(value.trim().toLowerCase())
}

/** Default preset colour for a newly created company. */
export const FALLBACK_PRESET_COLOR = '#5c34d4'
