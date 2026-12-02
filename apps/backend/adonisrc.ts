import { indexEntities } from '@adonisjs/core/generators'
import { defineConfig } from '@adonisjs/core/app'
import { defineCommands } from '@kevinjohn/adonisjs-account-kit/define_commands'
import { generateRegistry } from '@tuyau/core/hooks'

export default defineConfig({
  /*
  |--------------------------------------------------------------------------
  | Experimental flags
  |--------------------------------------------------------------------------
  |
  | The following features will be enabled by default in the next major release
  | of AdonisJS. You can opt into them today to avoid any breaking changes
  | during upgrade.
  |
  */
  experimental: {},

  /*
  |--------------------------------------------------------------------------
  | Commands
  |--------------------------------------------------------------------------
  |
  | List of ace commands to register from packages. The application commands
  | will be scanned automatically from the "./commands" directory.
  |
  */
  commands: [
    () => import('@adonisjs/core/commands'),
    () => import('@adonisjs/lucid/commands'),
    () => import('@kevinjohn/adonisjs-sqlite-backup/commands'),
    () => import('@adonisjs/session/commands'),
    defineCommands({ exclude: ['account-kit:reset-link'] }),
    withoutAdmissionWithdrawal,
    () => import('@kevinjohn/adonisjs-access-control/commands'),
    () => import('@kevinjohn/adonisjs-masquerade/commands'),
  ],

  /*
  |--------------------------------------------------------------------------
  | Service providers
  |--------------------------------------------------------------------------
  |
  | List of service providers to import and register when booting the
  | application
  |
  */
  providers: [
    () => import('@adonisjs/core/providers/app_provider'),
    () => import('@adonisjs/core/providers/hash_provider'),
    {
      file: () => import('@adonisjs/core/providers/repl_provider'),
      environment: ['repl', 'test'],
    },
    () => import('@adonisjs/core/providers/vinejs_provider'),
    () => import('@adonisjs/session/session_provider'),
    () => import('@adonisjs/shield/shield_provider'),
    () => import('@adonisjs/lucid/database_provider'),
    () => import('@adonisjs/cors/cors_provider'),
    () => import('@adonisjs/static/static_provider'),
    () => import('@adonisjs/auth/auth_provider'),
    () => import('#providers/request_sign_in_provider'),
    () => import('@adonisjs/bouncer/bouncer_provider'),
    () => import('@adonisjs/mail/mail_provider'),
    () => import('@adonisjs/limiter/limiter_provider'),
    () => import('#providers/package_callbacks_provider'),
    () => import('@kevinjohn/adonisjs-account-kit/account_kit_provider'),
    () => import('#providers/account_gate_provider'),
    () => import('@kevinjohn/adonisjs-account-admission/admission_provider'),
    () => import('@kevinjohn/adonisjs-masquerade/masquerade_provider'),
    () => import('@kevinjohn/adonisjs-masquerade/account-kit/provider'),
    () => import('@kevinjohn/adonisjs-access-control/access_control_provider'),
    () => import('@kevinjohn/adonisjs-lucid-soft-delete/lucid_soft_delete_provider'),
    { file: () => import('#providers/maintenance_provider'), environment: ['web'] },
    () => import('#providers/api_provider'),
    () => import('@kevinjohn/adonisjs-sqlite-backup/sqlite_backup_provider'),
    () => import('#providers/backup_provider'),
    () =>
      import('@kevinjohn/adonisjs-confirm-action-with-password/password_confirmations_provider'),
  ],

  /*
  |--------------------------------------------------------------------------
  | Preloads
  |--------------------------------------------------------------------------
  |
  | List of modules to import before starting the application.
  |
  */
  preloads: [
    () => import('#start/resource_limits'),
    () => import('#start/routes'),
    () => import('#start/kernel'),
    () => import('#start/validator'),
    () => import('#start/events'),
    { file: () => import('#start/startup_checks'), environment: ['web', 'test'] },
  ],

  /*
  |--------------------------------------------------------------------------
  | Tests
  |--------------------------------------------------------------------------
  |
  | List of test suites to organize tests by their type. Feel free to remove
  | and add additional suites.
  |
  */
  tests: {
    suites: [
      {
        files: ['tests/unit/**/*.spec.{ts,js}'],
        name: 'unit',
        timeout: 2000,
      },
      {
        files: ['tests/functional/**/*.spec.{ts,js}'],
        name: 'functional',
        timeout: 30000,
      },
    ],
    forceExit: false,
  },

  /*
  |--------------------------------------------------------------------------
  | Metafiles
  |--------------------------------------------------------------------------
  |
  | A collection of files you want to copy to the build folder when creating
  | the production build.
  |
  */
  metaFiles: [{ pattern: 'public/**', reloadServer: false }],

  hooks: {
    init: [
      indexEntities({
        transformers: { enabled: true },
      }),
      generateRegistry({ validationErrorType: false }),
    ],
  },
})

/**
 * Account Admission's commands without `admission:revoke`: approval is for joining, and Suspend is
 * the one way to cut off a member (#2744). The package offers no exclude option yet
 * (Kevinjohn/oss-adonisjs-account-admission#32), so its loader is filtered here.
 */
async function withoutAdmissionWithdrawal() {
  const loader = await import('@kevinjohn/adonisjs-account-admission/commands')
  const excluded = (metaData: { commandName: string }) =>
    metaData.commandName === 'admission:revoke'
  return {
    async getMetaData() {
      const commands = await loader.getMetaData()
      return commands.filter((command) => !excluded(command))
    },
    getCommand: (metaData: Parameters<typeof loader.getCommand>[0]) =>
      excluded(metaData) ? Promise.resolve(null) : loader.getCommand(metaData),
  }
}
