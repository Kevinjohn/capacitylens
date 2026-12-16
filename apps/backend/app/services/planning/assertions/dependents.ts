import {
  isAllocationAttributionAllowed,
  resolveEffectiveProjectId,
  removeAllocationAttribution,
  validateAllocationAssignment,
} from '@capacitylens/shared/lib/integrity'
import type { ValidationResult } from '@capacitylens/shared/lib/integrity'
import type { Activity, AppData, ID, Resource } from '@capacitylens/shared/types/entities'
import { throwDomainError } from '@capacitylens/shared/domain/errors'
import type { DomainErrorCode } from '@capacitylens/shared/domain/errors'
import {
  resolveOwnedRow,
  listValidationAllocations,
} from '#services/planning/assertions/validation_rows'

interface AssertAllocationPairStaysValidOptions {
  data: AppData
  companyId: ID
  id: ID
  edit:
    | { side: 'resource'; merged: Resource; existing?: Resource }
    | { side: 'activity'; merged: Activity; existing?: Activity }
  code: DomainErrorCode
  message: string
}

interface AssertResourceProjectAllowsDependentsOptions {
  data: AppData
  companyId: ID
  resourceId: ID
  merged: Resource
  existing?: Resource | undefined
}

interface AssertActivityProjectAllowsDependentsOptions {
  data: AppData
  companyId: ID
  activityId: ID
  merged: Activity
  existing?: Activity | undefined
}

/** Reject a placeholder project change that newly invalidates an existing allocation’s assignment.
 * @throws DomainError; unrelated pre-existing invalidity is tolerated. */
function assertResourceProjectAllowsDependents({
  data,
  companyId,
  resourceId,
  merged,
  existing,
}: AssertResourceProjectAllowsDependentsOptions): void {
  if (merged.kind !== 'placeholder' || (existing && merged.projectId === existing.projectId)) {
    return
  }
  assertAllocationPairStaysValid({
    data,
    companyId,
    id: resourceId,
    edit: { side: 'resource', merged, ...(existing === undefined ? {} : { existing }) },
    code: 'E_PLACEHOLDER_PROJECT_DEPENDENTS',
    message: 'Reassign or remove this placeholder’s work before changing its bound project.',
  })
}

// Compare the edited endpoint before and after against each allocation’s unchanged endpoint.
// Reject only newly invalid assignments so unrelated edits do not become a repair boundary.
function assertAllocationPairStaysValid({
  data,
  companyId,
  id,
  edit,
  code,
  message,
}: AssertAllocationPairStaysValidOptions): void {
  for (const allocation of listValidationAllocations({
    data,
    companyId,
    side: edit.side,
    id,
  })) {
    let before: ValidationResult | undefined
    let after: ValidationResult
    if (edit.side === 'resource') {
      const activity = resolveOwnedRow<Activity>({
        data,
        table: 'activities',
        id: allocation.activityId,
        companyId,
      })
      if (!activity) continue
      const projectId = resolveEffectiveProjectId(allocation, activity)
      before = edit.existing && validateAllocationAssignment(edit.existing, projectId)
      after = validateAllocationAssignment(edit.merged, projectId)
    } else {
      const resource = resolveOwnedRow<Resource>({
        data,
        table: 'resources',
        id: allocation.resourceId,
        companyId,
      })
      if (!resource) continue
      before =
        edit.existing &&
        validateAllocationAssignment(resource, resolveEffectiveProjectId(allocation, edit.existing))
      const allocationAfter = isAllocationAttributionAllowed(edit.merged.kind)
        ? allocation
        : removeAllocationAttribution(allocation)
      after = validateAllocationAssignment(
        resource,
        resolveEffectiveProjectId(allocationAfter, edit.merged)
      )
    }
    // With no existing endpoint, treat the prior assignment as valid so new invalidity is rejected.
    if ((before === undefined || before.ok) && !after.ok) throwDomainError(code, message)
  }
}

// The mirror of assertResourceProjectAllowsDependents for activity project edits: moving a project
// activity (or turning project-less work into project work) must not retroactively invalidate a
// placeholder allocation. Existing corrupt rows do not block unrelated activity edits.
/** Reject an activity project/kind edit that newly invalidates an existing placeholder allocation.
 * @throws DomainError; unrelated pre-existing invalidity is tolerated. */
function assertActivityProjectAllowsDependents({
  data,
  companyId,
  activityId,
  merged,
  existing,
}: AssertActivityProjectAllowsDependentsOptions): void {
  // Kind changes can change whether allocation-level attribution is effective, so both fields feed
  // the placeholder rule on this side.
  if (
    existing !== undefined &&
    merged.kind === existing.kind &&
    merged.projectId === existing.projectId
  ) {
    return
  }
  assertAllocationPairStaysValid({
    data,
    companyId,
    id: activityId,
    edit: { side: 'activity', merged, ...(existing === undefined ? {} : { existing }) },
    code: 'E_ACTIVITY_PROJECT_DEPENDENTS',
    message: 'Reassign placeholder work before changing this activity’s project.',
  })
}

export { assertActivityProjectAllowsDependents, assertResourceProjectAllowsDependents }
