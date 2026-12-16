import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import {
  RESOURCE_KINDS,
  buildExternalCapacityDefaults,
  buildPlaceholderCapacityDefaults,
} from '@capacitylens/shared/types/entities'
import type { Resource, ResourceKind } from '@capacitylens/shared/types/entities'
import { isSameWeekdays } from '#services/planning/rules/resource_working_pattern'

// What each resource kind requires of a resource row, written once. The planning request, the
// merged-row write and the company import each check a row against it and word their own refusals.

/** Fields whose value a resource kind can fix. */
export type KindFixedField =
  'workingDays' | 'halfDays' | 'employmentType' | 'engagement' | 'workingHoursPerDay' | 'color'

/** Fields a resource kind can leave unused, so they stay empty. */
export type KindUnusedField =
  | 'disciplineId'
  | 'projectId'
  | 'firstAvailableDate'
  | 'lastAvailableDate'
  | 'avatarUrl'
  | 'isFavourite'

/** What a resource kind requires of a resource row. */
export interface ResourceKindRule {
  /** A resource of this kind must have a name. */
  requiresName: boolean
  /** The values every resource of this kind holds, in the order they are checked. */
  fixed: Partial<Pick<Resource, KindFixedField>>
  /** The fields a resource of this kind leaves empty, in the order they are checked. */
  unused: readonly KindUnusedField[]
}

const ALL_UNUSED: readonly KindUnusedField[] = [
  'disciplineId',
  'projectId',
  'firstAvailableDate',
  'lastAvailableDate',
  'avatarUrl',
]

// Factories, so every caller gets its own weekday arrays.
const RESOURCE_KIND_RULES: Record<ResourceKind, () => ResourceKindRule> = {
  // A person chooses their own capacity; only a placeholder is bound to a project.
  person: () => ({ requiresName: true, fixed: {}, unused: ['projectId'] }),
  // A placeholder works the company's week, so its stored pattern is the inert default.
  placeholder: () => {
    const { workingDays, halfDays } = buildPlaceholderCapacityDefaults()
    return {
      requiresName: false,
      fixed: { workingDays, halfDays, engagement: 'studio' },
      unused: ['firstAvailableDate', 'lastAvailableDate', 'avatarUrl', 'isFavourite'],
    }
  },
  // An external party has no capacity, so every capacity field holds its silent default.
  external: () => {
    const { workingDays, halfDays, employmentType, engagement, workingHoursPerDay } =
      buildExternalCapacityDefaults()
    return {
      requiresName: true,
      fixed: {
        workingDays,
        halfDays,
        employmentType,
        engagement,
        workingHoursPerDay,
        color: NEUTRAL_COLOR,
      },
      unused: ALL_UNUSED,
    }
  },
}

/** Return whether a value is one of the resource kinds. */
export function isResourceKind(value: unknown): value is ResourceKind {
  return (RESOURCE_KINDS as readonly unknown[]).includes(value)
}

/** The rule of a resource kind, or undefined for a value that is not a resource kind. */
export function getResourceKindRule(kind: unknown): ResourceKindRule | undefined {
  return isResourceKind(kind) ? RESOURCE_KIND_RULES[kind]() : undefined
}

/** The fields the rule fixes, in the order they are checked. */
export function listFixedFields(rule: ResourceKindRule): KindFixedField[] {
  return Object.keys(rule.fixed) as KindFixedField[]
}

/** True when the rule does not fix the field, or the value is the fixed one. */
export function holdsFixedValue(
  rule: ResourceKindRule,
  field: KindFixedField,
  value: unknown
): boolean {
  const fixed = rule.fixed[field]
  if (fixed === undefined) return true
  return Array.isArray(fixed) ? isSameWeekdays(value, fixed) : value === fixed
}
