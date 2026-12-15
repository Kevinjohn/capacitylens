// Sessions use the kit's database-backed session registry with the idle expiry from
// `SESSION_IDLE_EXPIRY` and the absolute cap from `SESSION_ABSOLUTE_EXPIRY`.

import { publicOrigin } from '#config/public_origin'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import {
  createActionUrls,
  createMailNotifications,
  defineConfig,
} from '@kevinjohn/adonisjs-account-kit'
import type { NotificationCallbacks } from '@kevinjohn/adonisjs-account-kit/types'
import {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_INPUT_CODE_UNITS,
} from '@capacitylens/shared/domain/password'
import { SESSION_ABSOLUTE_EXPIRY, SESSION_IDLE_EXPIRY } from '#config/session'
import capacitylens from '#config/capacitylens'
import logger from '@adonisjs/core/services/logger'

// Each link carries its token as `#token=…`, which browsers never send to the server.
const urls = createActionUrls({
  backendOrigin: publicOrigin.origin,
  appFrontendUrl: publicOrigin.origin,
  destinations: {
    passwordReset: 'reset-password',
    emailVerification: 'verify-email',
    emailChange: 'confirm-email-change',
    invitation: 'invitation',
  },
  environment: app.inProduction ? 'production' : app.inTest ? 'test' : 'development',
})

const mailNotifications = createMailNotifications({
  from: env.get('CAPACITYLENS_MAIL_FROM') || 'noreply@capacitylens.local',
  brandName: 'CapacityLens',
})

function whenMailConfigured<Args extends unknown[]>(
  send: (...args: Args) => Promise<void>
): (...args: Args) => Promise<void> {
  return async (...args) => {
    if (capacitylens.mailConfigured) await send(...args)
  }
}

// Resolved when the callback runs, through the binding the callbacks provider registers.
const invitationLinkCapture = () => app.container.make('capacitylens.invitation_link_capture')

// Without a mail host every account email is skipped, so nothing is queued for `localhost:25`.
// Each call checks again: tests set `CAPACITYLENS_MAIL_HOST` at runtime. Invitations hand the
// one-time acceptance URL back to the active request capture slot when mail is unconfigured.
const notify: NotificationCallbacks = {
  passwordResetProvision: whenMailConfigured(mailNotifications.passwordResetProvision),
  accountActivationProvision: whenMailConfigured(mailNotifications.accountActivationProvision),
  invitationProvision: async (invitation, url) => {
    if (capacitylens.mailConfigured) {
      await mailNotifications.invitationProvision(invitation, url)
      return
    }
    const linkCapture = await invitationLinkCapture()
    if (!linkCapture.record(url)) {
      logger.warn(
        { code: 'INVITATION_LINK_CAPTURE_MISSED' },
        'Invitation link generated without an active request capture slot'
      )
    }
  },
  emailChangeProvision: whenMailConfigured(mailNotifications.emailChangeProvision),
  emailChanged: whenMailConfigured(mailNotifications.emailChanged),
  passwordResetCompleted: whenMailConfigured(mailNotifications.passwordResetCompleted),
  passwordChanged: whenMailConfigured(mailNotifications.passwordChanged),
  socialIdentityLinked: whenMailConfigured(mailNotifications.socialIdentityLinked),
  socialIdentityUnlinked: whenMailConfigured(mailNotifications.socialIdentityUnlinked),
  magicLinkProvision: whenMailConfigured(mailNotifications.magicLinkProvision),
  accountDeleted: whenMailConfigured(mailNotifications.accountDeleted),
}

export default defineConfig({
  enabled: [
    'passwordReset',
    'emailVerification',
    'emailPasswordManagement',
    'registration',
    'invitations',
    'sessionManagement',
    'accountDeletion',
  ],
  // Ordinary registration exists only behind the application's own sign-up route, after setup.
  registration: {
    availability: capacitylens.allowOpenSignUp ? 'application' : 'closed',
  },
  authentication: { strategy: 'session', guard: 'web' },
  // Invitations a deleted person sent stay acceptable; the Kit clears their inviter instead.
  accountDeletion: { invitations: 'keep' },
  sessionManagement: { idleExpiry: SESSION_IDLE_EXPIRY, absoluteExpiry: SESSION_ABSOLUTE_EXPIRY },
  // One lifetime for every invitation; the documentation names it.
  expiresIn: { invitation: '7d' },
  // The routes count Unicode code points against the shared limits; these are the Kit's UTF-16 bounds.
  // Screening is offline only: the bundled common list, the account's email and the product name.
  // Breached-password lookups stay off, so setting a password makes no network request.
  passwordPolicy: {
    minLength: MIN_PASSWORD_LENGTH,
    maxLength: MAX_PASSWORD_INPUT_CODE_UNITS,
    rejectCommon: true,
    rejectAccountEmail: true,
    contextWords: ['capacitylens', 'capacity lens'],
  },
  limiterSecret: env.get('APP_KEY'),
  limiterNamespace: 'capacitylens',
  ...(app.inTest ? { throttle: { requests: 100, duration: '15m' } } : {}),
  urls,
  notify,
  delivery: 'best-effort',
})
