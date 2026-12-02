import type { CommandMetaData } from '@adonisjs/core/types/ace'
import {
  getCommand as getAdmissionCommand,
  getMetaData as getAdmissionMetaData,
} from '@kevinjohn/adonisjs-account-admission/commands'

/*
 * Account Admission's commands without `admission:revoke`: approval is for joining, and Suspend is
 * the one way to cut off a member (#2744). The package offers no exclude option yet
 * (Kevinjohn/oss-adonisjs-account-admission#32), so this loader filters its list. The `_` prefix
 * keeps the Ace loader from reading this file as a command.
 */
const isWithdrawal = (metaData: Pick<CommandMetaData, 'commandName'>) =>
  metaData.commandName === 'admission:revoke'

/** The package's commands, less approval withdrawal. */
export async function getMetaData() {
  const commands = await getAdmissionMetaData()
  return commands.filter((command) => !isWithdrawal(command))
}

/** Loads a listed command; approval withdrawal is never loaded. */
export async function getCommand(metaData: CommandMetaData) {
  return isWithdrawal(metaData) ? null : getAdmissionCommand(metaData)
}
