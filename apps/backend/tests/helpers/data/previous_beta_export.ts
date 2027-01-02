import { readFileSync } from 'node:fs'

/** The SHA-256 of the file as the previous beta served it. */
export const PREVIOUS_BETA_EXPORT_DIGEST =
  'b836b15866b32bad78e3a17f1aae0c3ea0ef054708d79285dfaaa97741c9db07'

/**
 * Reads the exact bytes of a full Owner export downloaded from CapacityLens v0.104.1-beta.
 *
 * @remarks
 * Produced on 2 January 2027 by the application at tag `v0.104.1-beta`, commit
 * `f5f9ca581ef00f22bc2be6b7e49832cf70f1eef6`, on a fresh database. The fictional Larkspur & Finch
 * Studio was entered through that release's HTTP API and downloaded from its company export route.
 * It holds changed settings, an Internal client with a linked project, a private client and project,
 * an archived client, activity and person, every resource kind, a repeat series, time off and
 * closures. Never reformat, edit or regenerate it with a later release: that would remove the
 * evidence that the previous release's own file still imports.
 */
export function readPreviousBetaExport() {
  return readFileSync(new URL('./capacitylens_0_104_1_beta_export.json', import.meta.url))
}
