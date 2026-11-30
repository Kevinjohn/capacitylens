import type { ApplicationService } from '@adonisjs/core/types'
import type { SqliteBackup } from '@kevinjohn/adonisjs-sqlite-backup'
import { AccountKitCallbackConfiguration } from '@kevinjohn/adonisjs-account-kit'
import { MasqueradeCallbackRegistration } from '@kevinjohn/adonisjs-masquerade'
import { PasswordConfirmationAuthorization } from '@kevinjohn/adonisjs-confirm-action-with-password'
import BackupProvider from '#providers/backup_provider'
import PackageCallbacksProvider from '#providers/package_callbacks_provider'
import { AdmissionRuleService } from '#services/account_kit/admission_rule_service'

export function makeApplication(
  backup: BackupService,
  environment = 'web',
  directory = backup.config.directory
) {
  return {
    getEnvironment: () => environment,
    config: {
      get: (key: string) => (key === 'backup' ? { ...backup.config, directory } : undefined),
    },
    container: {
      make: async (key: string) => {
        if (key !== 'sqlite.backup') throw new Error(`Unexpected binding ${key}`)
        return backup
      },
    },
  } as unknown as ApplicationService
}

export type BackupService = Pick<
  SqliteBackup,
  'config' | 'livePath' | 'checkSource' | 'prepareDirectory' | 'create' | 'prune'
>
export const DAY_MS = 24 * 60 * 60_000

export class LoggedProvider extends BackupProvider {
  messages: string[] = []
  levels = new Map<string, string>()
  protected log(message: string, level = 'info') {
    this.messages.push(message)
    this.levels.set(message, level)
  }
}

type Factory = () => unknown

/** The package bindings the provider registers its callback factories with. */
const registrations: unknown[] = [
  AccountKitCallbackConfiguration,
  MasqueradeCallbackRegistration,
  PasswordConfirmationAuthorization,
]

/** Boots the provider against a recording container and returns the factories it registered. */
export async function registerCallbacks(rules: unknown) {
  const factories: Record<string, Factory> = {}
  const made: unknown[] = []
  const services = {
    recordInvitationAccepted: async () => {},
    withDeletionRecords: (callback: unknown) => callback,
    requireRegistrationDisplayName: () => 'Diana Prince',
  }
  const container = {
    make: async (key: unknown) => {
      made.push(key)
      if (registrations.includes(key)) {
        const name = (key as { name: string }).name
        return { register: (factory: Factory) => (factories[name] = factory) }
      }
      return key === AdmissionRuleService ? rules : services
    },
  }
  await new PackageCallbacksProvider({ container } as unknown as ApplicationService).boot()
  return { factories, made }
}
