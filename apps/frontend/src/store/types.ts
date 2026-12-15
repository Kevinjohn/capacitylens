import type { Draft, Patch } from '@/lib/entityDrafts'
import type { FilterPatch, Filters } from './filters'
import type { RepeatPattern } from '@capacitylens/shared/lib/repeatingDates'
export * from '@/lib/entityDrafts'
export * from './filters'
import type { WeeksZoom } from '@/lib/schedulerConfig'
import type { BarLabelPreferences, UtilisationPreferences } from '@/lib/displayPrefs'
import type { ThemePreference } from '@/lib/theme'
import type { AccessGrant, Role } from '@capacitylens/shared/domain/access'
import type { MasqueradeState } from '@/auth/masqueradeApi'
import type {
  Activity,
  Allocation,
  AppData,
  Client,
  Closure,
  Company,
  Discipline,
  ID,
  ISODate,
  Phase,
  Project,
  Resource,
  TimeOff,
} from '@capacitylens/shared/types/entities'
import type { PlanningCacheMetadata } from '@/data/planning/planningCacheTypes'
import type { ScheduleHistoryState } from '@/data/planning/scheduleHistory'
import type { PlanningIntentRequest } from '@/data/planning/planningIntents'
import type { PlanningMutationSuccess } from '@/api/planningContracts'

/** The pattern and inclusive last start of a repeated create; the server places each occurrence. */
export interface RepeatRange {
  pattern: RepeatPattern
  until: ISODate
}

/** A create action can be blocked until a writable role is confirmed. */
export type CreateResult<T> = { kind: 'created'; value: T } | { kind: 'blocked' }

/** The capacity advisory the server computed for the allocation rows a save wrote. */
export type AllocationSaveAdvisory = Pick<PlanningMutationSuccess, 'advisory' | 'repeatAdvisory'>

/** An allocation create result that also carries the save reply's capacity advisory. */
export type AllocationCreateResult<T> =
  ({ kind: 'created'; value: T } & AllocationSaveAdvisory) | { kind: 'blocked' }

/** Store actions writing active-company entities through the canonical planning transport. */
export interface StoreEntityActions {
  addDiscipline: (input: Omit<Draft<Discipline>, 'sortOrder'>) => Promise<CreateResult<Discipline>>
  updateDiscipline: (id: ID, patch: Patch<Discipline>, expectedUpdatedAt?: string) => Promise<void>
  deleteDiscipline: (id: ID, expectedUpdatedAt?: string) => Promise<void>
  addResource: (input: Draft<Resource>) => Promise<CreateResult<Resource>>
  updateResource: (id: ID, patch: Patch<Resource>, expectedUpdatedAt?: string) => Promise<void>
  addClient: (input: Draft<Client>) => Promise<CreateResult<Client>>
  updateClient: (id: ID, patch: Patch<Client>, expectedUpdatedAt?: string) => Promise<void>
  addProject: (input: Draft<Project>) => Promise<CreateResult<Project>>
  updateProject: (id: ID, patch: Patch<Project>, expectedUpdatedAt?: string) => Promise<void>
  addPhase: (input: Draft<Phase>) => Promise<CreateResult<Phase>>
  updatePhase: (id: ID, patch: Patch<Phase>, expectedUpdatedAt?: string) => Promise<void>
  deletePhase: (id: ID, expectedUpdatedAt?: string) => Promise<void>
  addActivity: (input: Draft<Activity>) => Promise<CreateResult<Activity>>
  updateActivity: (id: ID, patch: Patch<Activity>, expectedUpdatedAt?: string) => Promise<void>
  deleteActivity: (
    id: ID,
    expectedUpdatedAt?: string
  ) => Promise<PlanningMutationSuccess | undefined>
  addAllocation: (input: Draft<Allocation>) => Promise<AllocationCreateResult<Allocation>>
  addRepeatedAllocation: (
    input: Draft<Allocation>,
    repeat: RepeatRange
  ) => Promise<AllocationCreateResult<Allocation[]>>
  duplicateAllocation: (
    sourceId: ID,
    input: Draft<Allocation>
  ) => Promise<AllocationCreateResult<Allocation>>
  updateAllocation: (
    id: ID,
    patch: Patch<Allocation>,
    expectedUpdatedAt?: string
  ) => Promise<false | AllocationSaveAdvisory>
  reassignAllocation: (
    id: ID,
    placement: Pick<Allocation, 'resourceId' | 'startDate' | 'endDate'>,
    expectedUpdatedAt?: string
  ) => Promise<false | AllocationSaveAdvisory>
  deleteAllocation: (id: ID, expectedUpdatedAt?: string) => Promise<void>
  deleteAllocationSeriesFrom: (id: ID, expectedUpdatedAt?: string) => Promise<void>
  addTimeOff: (input: Draft<TimeOff>) => Promise<CreateResult<TimeOff>>
  addRepeatedTimeOff: (
    input: Draft<TimeOff>,
    repeat: RepeatRange
  ) => Promise<CreateResult<TimeOff[]>>
  updateTimeOff: (id: ID, patch: Patch<TimeOff>, expectedUpdatedAt?: string) => Promise<void>
  deleteTimeOff: (id: ID, expectedUpdatedAt?: string) => Promise<void>
  addClosure: (input: Draft<Closure>) => Promise<CreateResult<Closure>>
  updateClosure: (id: ID, patch: Patch<Closure>, expectedUpdatedAt?: string) => Promise<void>
  deleteClosure: (id: ID, expectedUpdatedAt?: string) => Promise<void>
}

/** Runtime state for the current masquerade session. */
export type MasqueradeRuntimeState =
  { kind: 'inactive' } | { kind: 'active'; state: MasqueradeState; generation: number }

/** A user notice and severity. Info auto-dismisses; warnings and errors remain until
 * dismissed so consequential advisories and failures can be read. Warnings use the
 * neutral treatment and errors use the danger accent.
 */
export interface Notice {
  message: string
  tone: 'info' | 'warning' | 'error'
}

/** A directory entry for a company the current identity may access. Entries stay separate
 * from the active company set. An unavailable role stays unresolved until refreshed.
 */
export interface CompanySummary {
  id: ID
  name: string
  role: Role
  roleStatus?: 'resolved' | 'unavailable'
  /** The server's grant for this membership; absent when the row did not carry a valid one. */
  grant?: AccessGrant
}

export type { WeeksZoom }

/** What a draw-on-a-lane gesture creates. */
export type DrawMode = 'work' | 'timeOff'

/** UI state that controls scheduler zoom, range, and interaction modes. */
export interface SchedulerUI {
  /** Number of visible weeks used to derive column width. */
  zoom: WeeksZoom
  originDate: ISODate
  rangeDays: number
  /** Date brought into view by a recenter request. */
  focusDate: ISODate
  /** Entity kind created by a lane draw gesture. */
  drawMode: DrawMode
  selectedAllocationId: ID | null
  filters: Filters
  /** Keys of collapsed discipline groups. */
  collapsedGroups: string[]
  /** Token that requests focusDate be brought back into view. */
  recenterToken: number
  /** Transient resource-row jump. Each request starts unconsumed; SchedulerGrid consumes it only
   * after finding and scrolling the row, so a temporarily hidden row can retry without replaying
   * after success. Token-per-request supports repeated jumps to the same id. Never persisted or
   * placed on the undo stack. */
  scrollToResource: { id: ID; token: number; consumed: boolean } | null
}

/** Lifecycle of the latest company directory read, independently of its retained entries. */
export type CompanySummariesLoadState = 'idle' | 'loading' | 'loaded' | 'failed'

type SetCompanySummariesOptions = {
  list: CompanySummary[]
  complete?: boolean | undefined
  ambiguous?: boolean | undefined
}
type SetDirtyFormSourceOptions = { source: symbol; dirty: boolean }
type SetUtilisationPrefOptions = { key: keyof UtilisationPreferences; value: boolean }
type SetBarLabelPrefOptions = { key: keyof BarLabelPreferences; value: boolean }

/** Shows a notice with the given tone (default `info`), or clears it with null. */
export type SetNotice = (message: string | null, tone?: 'info' | 'warning' | 'error') => void

/** Public state and actions exposed by the application store. */
export interface StoreState extends StoreEntityActions {
  data: AppData
  ui: SchedulerUI
  hydrated: boolean
  /** The company currently in view, or null when no company is active. Never persisted. */
  activeCompanyId: ID | null
  /** The server-sourced directory of companies this user may access. Set by useCompanySummaries
   * from the user’s memberships. Separate from `data` because `data` holds only the active set.
   * Never persisted. */
  companySummaries: CompanySummary[]
  companySummariesLoadState: CompanySummariesLoadState
  /** Whether the published directory was wholly valid. A partial response cannot prove uniqueness.
   * Transient and never persisted. */
  companySummariesComplete: boolean
  /** A server directory read found multiple installation companies. Kept until an authoritative refresh/reset. */
  companySummariesAmbiguous: boolean
  /** Planning cache metadata. Page-local. */
  planning: PlanningCacheMetadata
  /** Client-side schedule undo/redo availability for recent allocation and time-off changes. */
  scheduleHistory: ScheduleHistoryState
  /** Advances only when a current planning request confirms that sign-in access was lost. */
  planningAuthLossVersion: number
  /** Submit one typed planning intent and resolve with the server reply after authoritative
   * reconciliation, or with nothing when a viewer is blocked from writing. */
  sendPlanningIntent: (
    intentRequest: PlanningIntentRequest
  ) => Promise<PlanningMutationSuccess | undefined>
  /** Current user notice, or null. Dismissal and treatment follow Notice. */
  notice: Notice | null
  /** Latest keyboard capacity announcement and sequence token. The token makes equal
   * consecutive messages announce again. Pointer gestures do not publish announcements.
   * Transient and excluded from persistence and undo history.
   */
  srAnnouncement: { text: string; seq: number } | null
  /** True while any registered form/operation has unsaved work, drives the unsaved-changes guards
   * (dialog backdrop/Escape, beforeunload). Derived from source ownership, never persisted. */
  dirtyForm: boolean
  /** Internal owner set from which dirtyForm is derived. Transient and never persisted. */
  dirtyFormSources: ReadonlySet<symbol>
  /** The allocation currently being dragged/resized, or null. Transient UI (like
   * dirtyForm), never persisted, never on the undo stack. Lets the scheduler pin the
   * dragged row so a mid-gesture vertical scroll can't virtualise it out and orphan the
   * drag (the document pointer listeners would be torn down on unmount). */
  draggingAllocationId: ID | null
  /** Colour-scheme preference. Device-global, not part of company data: kept in the
   * store only for reactivity, persisted to its own localStorage key by setTheme. */
  theme: ThemePreference
  /** Utilisation display toggles. Device-global like `theme`, persisted to their
   * own localStorage key, not part of company data. */
  utilisationPrefs: UtilisationPreferences
  /** Allocation-bar label toggles (client/project context before the activity name).
   * Device-global like `utilisationPrefs`, own localStorage key. */
  barLabelPrefs: BarLabelPreferences
  /** Sidebar open (labels) vs collapsed (icon rail). Device-global like `theme`,
   * own localStorage key; the first-run default is viewport-derived (collapsed
   * on small screens, open on desktop). */
  sidebarOpen: boolean
  /** Shrink the weekend (Sat/Sun) columns on the schedule to a sliver. Device-global like
   * `theme`, own localStorage key, not in AppData/export, and defaults on. */
  minimiseWeekends: boolean
  /** After a free horizontal scroll settles, floor the grid's left edge to the current week's
   * first day. Always true for users; read once from a test-only storage override (see
   * `readStoredWeekSnapOverride`). The navigation snap (zoom / Prev-Next / date-picker) is
   * independent of this flag. */
  weekSnapEnabled: boolean
  /** Monotonic invalidation token for server-owned membership state. Member mutations bump it so
   * the current directory-request owner re-reads the caller's effective role/list without an
   * company switch or page reload. Transient: never persisted or included in undo history. */
  membershipRevision: number
  /** Session-backed read projection. Every non-inactive phase blocks local writes while the
   * masquerade model establishes or removes the authoritative server projection. */
  masquerade: MasqueradeRuntimeState

  /** Patch a company's settings. Throws a display-safe `Error` on invalid working days. */
  updateCompany: (id: ID, patch: Patch<Company>, expectedUpdatedAt?: string) => Promise<void>
  /** Enter a company, or clear the active company. An unknown id clears selection with a notice. */
  setActiveCompany: (id: ID | null) => void
  /** Replace the company directory. */
  setCompanySummaries: (options: SetCompanySummariesOptions) => void

  /** Record whether the initial load has finished. */
  setHydrated: (value: boolean) => void
  /** Show a notice with the given tone (default `info`), or clear it with null. */
  setNotice: SetNotice
  /** Announce a capacity outcome to the grid's polite aria-live region (WCAG 4.1.3). Bumps `seq`
   * so the same text re-announces (an aria-live region re-reads only on a content change). Call
   * only after a successful keyboard-committed allocation edit, pointer drags give sighted
   * feedback and must not announce. Transient, never persisted/undone. */
  announceCapacity: (text: string) => void
  /** Publish or clear one component's dirty contribution without disturbing another owner. */
  setDirtyFormSource: (options: SetDirtyFormSourceOptions) => void
  /** Mark/clear the allocation being dragged (drives the grid's drag-pin). */
  setDraggingAllocation: (id: ID | null) => void
  /** Set the colour-scheme preference: persist it, repaint the DOM, update state. */
  setTheme: (pref: ThemePreference) => void
  /** Toggle a single utilisation display preference: persist and update state. */
  setUtilisationPref: (options: SetUtilisationPrefOptions) => void
  /** Toggle a single bar-label display preference: persist and update state. */
  setBarLabelPref: (options: SetBarLabelPrefOptions) => void
  /** Open/collapse the sidebar: persist the choice and update state. */
  setSidebarOpen: (open: boolean) => void
  /** Toggle the minimise-weekends preference: persist and update state. */
  setMinimiseWeekends: (value: boolean) => void
  /** Invalidate all client projections derived from company membership. */
  invalidateMemberships: () => void
  /** Replace the view-as-member runtime state. */
  setMasquerade: (state: MasqueradeRuntimeState) => void
  /** Load the active company's canonical planning snapshot, entering its planning context first. */
  refreshPlanning: (options?: { fresh?: boolean; quiet?: boolean }) => Promise<boolean>
  /** Check that a ready planning view is still current, at most once per
   * `PLANNING_REVALIDATION_INTERVAL_MS`; retry a failed read. Resolves false when nothing was read. */
  revalidatePlanning: () => Promise<boolean>
  /** End the current planning context and discard private planning rows. */
  clearPlanning: () => void
  /** Atomically claim an out-of-band replacement; release is idempotent for its context. */
  suspendPlanningIntents: () => (() => void) | null
  /** Whether the active canonical planning view is settled enough for a bulk replacement. */
  planningReadyForReplacement: () => boolean
  /** Undo the most recent client-recorded schedule change by sending standard inverse intents. */
  undoSchedule: () => Promise<boolean>
  /** Redo the most recently undone schedule change by sending standard planning intents. */
  redoSchedule: () => Promise<boolean>

  /** Set how many weeks the schedule shows. */
  setZoom: (zoom: WeeksZoom) => void
  /** Set the first date in view without snapping to a week start. */
  setOriginDate: (date: ISODate) => void
  /** Move the first date in view by `delta` days; negative moves back. */
  panDays: (delta: number) => void
  /** Bring the current week into view. */
  goToToday: () => void
  /** Bring the week containing `date` into view, using the company's week start. */
  goToDate: (date: ISODate) => void
  /** Choose whether drawing on a lane creates work or time off. */
  setDrawMode: (mode: DrawMode) => void
  /** Select an allocation, or clear the selection with null. */
  selectAllocation: (id: ID | null) => void
  /** Merge a partial patch into the schedule filters. */
  setFilters: (patch: FilterPatch) => void
  /** Reset every schedule filter. */
  clearFilters: () => void
  /** Collapse or expand the schedule group with this key. */
  toggleGroup: (key: string) => void
  /** Clear schedule filters (so the resource row is visible) then set
   * scrollToResource, SchedulerGrid watches this to scroll the row into view.
   * Transient UI: not persisted, not on the undo stack. */
  jumpToResource: (id: ID) => void
  /** Mark one exact resource-jump token consumed after its row was scrolled into view. A stale
   * acknowledgement never consumes a newer request. */
  consumeResourceJump: (token: number) => void
}
