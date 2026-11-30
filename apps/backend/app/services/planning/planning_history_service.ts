import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import PlanningHistory from '#models/planning_history'
import type { PlanningHistoryState, PlanningIntent } from '#validators/planning/contracts'

/** The most changes one history steps back or forward through. */
export const HISTORY_LIMIT = 50

/** An undo or redo entry remains usable for two hours after it is committed. */
export const HISTORY_ENTRY_LIFETIME_MILLISECONDS = 2 * 60 * 60 * 1000

/** A committed change and the intent that reverses it. */
export interface HistoryEntry {
  committedAt?: number
  forward: PlanningIntent
  inverse: PlanningIntent
}

export interface HistoryEntries {
  past: HistoryEntry[]
  future: HistoryEntry[]
}

/** The page, sign-in and person a history belongs to. */
export interface HistoryOwner {
  companyId: string
  sessionId: number
  actorId: string
  historyId: string
}

interface ReadHistoryOptions {
  trx: TransactionClientContract
  owner: HistoryOwner
  revision: number
  readNow: () => number
}

interface WriteHistoryOptions {
  trx: TransactionClientContract
  owner: HistoryOwner
  revision: number
  entries: HistoryEntries
  step: 'new' | 'undo' | 'redo'
  readNow: () => number
}

/** What a page with no current history can do. */
export const NO_HISTORY: PlanningHistoryState = { canUndo: false, canRedo: false }

const buildHistoryAvailability = (entries: HistoryEntries): PlanningHistoryState => ({
  canUndo: entries.past.length > 0,
  canRedo: entries.future.length > 0,
})

/** The caller's own undo and redo history, stored in the caller's transaction. */
export class PlanningHistoryService {
  /**
   * The owner's history when it is still current: written by this page, sign-in and person at the
   * company's present revision. Anything else is stale, because someone else's change has landed
   * or the page was reloaded.
   */
  async readHistory({
    trx,
    owner,
    revision,
    readNow,
  }: ReadHistoryOptions): Promise<HistoryEntries | null> {
    const row = await trx.from('planning_histories').where('company_id', owner.companyId).first()
    if (
      !row ||
      row.account_session_id !== owner.sessionId ||
      row.actor_id !== owner.actorId ||
      row.history_id !== owner.historyId ||
      row.revision !== revision
    ) {
      return null
    }
    const now = readNow()
    const entries = JSON.parse(row.entries_json) as HistoryEntries
    const isCurrent = (entry: HistoryEntry) =>
      typeof entry.committedAt === 'number' &&
      Number.isFinite(entry.committedAt) &&
      entry.committedAt <= now &&
      now - entry.committedAt < HISTORY_ENTRY_LIFETIME_MILLISECONDS
    // Each step must reverse the change above it first, so an unusable entry also ends every
    // entry beneath it, even one whose clock reading still looks current.
    const keepCurrentTop = (stack: HistoryEntry[]) =>
      stack.slice(stack.findLastIndex((entry) => !isCurrent(entry)) + 1)
    return { past: keepCurrentTop(entries.past), future: keepCurrentTop(entries.future) }
  }

  /** Whether the owner can undo or redo at this revision. */
  async readHistoryState(options: ReadHistoryOptions): Promise<PlanningHistoryState> {
    const entries = await this.readHistory(options)
    return entries ? buildHistoryAvailability(entries) : NO_HISTORY
  }

  /** Ends the company's history; stored inverses hold earlier field values. */
  async discardHistory(trx: TransactionClientContract, companyId: string) {
    // Undo history, not a product row.
    await trx.from('planning_histories').where('company_id', companyId).delete()
  }

  /** Replaces the company's one history row with the owner's entries at the committed revision. */
  async writeHistory({
    trx,
    owner,
    revision,
    entries,
    step,
    readNow,
  }: WriteHistoryOptions): Promise<PlanningHistoryState> {
    // Redo entries only ever come off the past, so bounding the past bounds both lists.
    const bounded = { past: entries.past.slice(-HISTORY_LIMIT), future: entries.future }
    await this.discardHistory(trx, owner.companyId)
    const committedStack = step === 'undo' ? bounded.future : bounded.past
    const committedEntry = committedStack.at(-1)
    if (!committedEntry) {
      throw new Error('A committed planning change must have a history entry.')
    }
    committedEntry.committedAt = readNow()
    await PlanningHistory.create(
      {
        companyId: owner.companyId,
        accountSessionId: owner.sessionId,
        actorId: owner.actorId,
        historyId: owner.historyId,
        revision,
        entriesJson: JSON.stringify(bounded),
      },
      { client: trx }
    )
    return buildHistoryAvailability(bounded)
  }
}
