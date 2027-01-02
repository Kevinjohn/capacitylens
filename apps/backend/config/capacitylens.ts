import env from '#start/env'

// Getters read the environment at call time: tests change these values with `env.set(...)`.
const capacitylens = {
  /** Whether a visitor may create an account without an invitation. */
  get allowOpenSignUp() {
    return env.get('CAPACITYLENS_ALLOW_OPEN_SIGN_UP')
  },
  /** The folder that holds database backups. */
  get backupDirectory() {
    return env.get('CAPACITYLENS_BACKUP_DIR')
  },
  /** Whether request and sign-in outcome logging is on. */
  get requestLogging() {
    return env.get('CAPACITYLENS_LOG') === '1'
  },
  /** The configured API requests per client a minute; 0 turns the limit off. */
  get rateLimit() {
    return env.get('CAPACITYLENS_RATE_LIMIT')
  },
  /** The date that replaces today, for tests and demonstrations. */
  get fixedToday() {
    const date = env.get('CAPACITYLENS_FIXED_TODAY')
    return date === '' ? undefined : date
  },
  /** Whether this process serves the disposable development demo. */
  get demo() {
    return env.get('CAPACITYLENS_DEMO') === true
  },
  /** Whether the development bootstrap creates the administrator account. */
  get createAdmin() {
    return env.get('CAPACITYLENS_CREATE_ADMIN_ADMIN')
  },
  /** The password the development bootstrap gives the administrator account. */
  get bootstrapAdminPassword() {
    return env.get('CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD')?.release()
  },
  /** The SQLite database file path. */
  get databasePath() {
    return env.get('CAPACITYLENS_DB')
  },
  /** The installation's starting UI language, used before a company exists and as the setup default. */
  get defaultLanguage() {
    return env.get('CAPACITYLENS_DEFAULT_LANGUAGE')
  },
  /** The SMTP host; mail is configured only when it is set. */
  get mailHost() {
    return env.get('CAPACITYLENS_MAIL_HOST')
  },
  /**
   * Whether this installation can send email. `config/mail.ts` refuses to start with a host and
   * incomplete settings, so a host is the whole answer.
   */
  get mailConfigured() {
    return Boolean(this.mailHost?.trim())
  },
  /** Marks a disposable test server whose database the tests reset; production refuses it. */
  get allowReset() {
    return env.get('CAPACITYLENS_ALLOW_RESET')
  },
  /** This process's environment, which an operator child process such as `app:upgrade` inherits. */
  get processEnvironment() {
    return process.env
  },
}

export default capacitylens
