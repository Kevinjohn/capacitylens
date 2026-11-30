// The optional allowed email domain comes from `CAPACITYLENS_ALLOWED_EMAIL_DOMAINS`. When an
// existing limited account needs invitation evidence, the operator uses the
// `admission:grant-invitation` command.
//
// The first identity comes from the operator's bootstrap invitation, printed by
// `admission:bootstrap`.

import env from '#start/env'
import { defineConfig } from '@kevinjohn/adonisjs-account-admission'

// Comma-separated, for example `example.com,example.org`; unset leaves the domain requirement off.
const domains = (env.get('CAPACITYLENS_ALLOWED_EMAIL_DOMAINS') ?? '')
  .split(',')
  .map((domain) => domain.trim().toLowerCase())
  .filter(Boolean)

/**
 * Every person needs an invitation and an Owner or Admin approval; bootstrap records both.
 * The product's rules come from the `capacitylens.admission_rules` binding the callbacks provider
 * registers. They are resolved when a callback runs, never while the container builds admission.
 */
export default defineConfig((app) => {
  const admissionRules = () => app.container.make('capacitylens.admission_rules')
  return {
    ...(domains.length > 0 ? { domains: { allowed: domains } } : {}),
    invitation: { required: true },
    approval: {
      required: true,
      authorize: {
        decide: async (actor, subject, context) => {
          const rules = await admissionRules()
          return rules.admissionAuthorize.decide(actor, subject, context)
        },
        list: async (actor, context) => {
          const rules = await admissionRules()
          return rules.admissionAuthorize.list(actor, context)
        },
      },
    },
  }
})
