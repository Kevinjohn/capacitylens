import { inject } from '@adonisjs/core'
import { args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import db from '@adonisjs/lucid/services/db'
import { AccountAdmission, errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import { normalizeAccountEmail } from '@capacitylens/shared/account/validation'
import OperatorCommand from '#commands/_operator_command'
import access from '#config/access_control'

const MEMBER_REFUSAL = 'This person is already a member. Suspend them in Team & access instead'

/**
 * Withdraws the approval of someone who has not joined a company, so an Owner or Admin can approve
 * them again. It replaces Account Admission's own command, which would also cut off a member:
 * Suspend is the one way to do that (#2744).
 */
export default class AdmissionRevoke extends OperatorCommand {
  static commandName = 'admission:revoke'
  static description = 'Withdraw the approval of a person who has not joined a company'
  static options: CommandOptions = { startApp: true }
  @args.string({ description: 'Email address of the account' }) declare email: string

  @inject()
  async run(admission: AccountAdmission) {
    const email = normalizeAccountEmail(this.email)
    const membership = await db
      .from(access.config.membershipsTable)
      .whereIn('user_id', db.from('users').where('email', email).select('id'))
      .first()
    if (membership) throw new Error(MEMBER_REFUSAL)
    const record = await admission.operator.revoke({ email })
    this.logger.log(
      JSON.stringify({ result: 'revoked', userId: record.userId, email: record.email })
    )
  }

  protected buildFailureMessage(error: unknown) {
    if (error instanceof admissionErrors.E_ADMISSION_USER_NOT_FOUND) return 'User not found'
    if (error instanceof admissionErrors.E_ADMISSION_INVALID_TRANSITION) {
      return 'This person has no approval to withdraw'
    }
    return error instanceof Error && error.message === MEMBER_REFUSAL
      ? MEMBER_REFUSAL
      : 'The approval was not withdrawn'
  }
}
