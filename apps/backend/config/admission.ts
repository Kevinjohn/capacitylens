// The optional allowed email domain comes from `CAPACITYLENS_ALLOWED_EMAIL_DOMAINS`. When an
// existing limited account needs approval and no Owner or Admin can give it, the operator uses the
// `admission:approve` command.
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
 * Every person needs an Owner or Admin approval. Accepting an Owner or Admin invitation records
 * that approval (see the callbacks provider); an open sign-up asks for it with Request admission.
 * Bootstrap records the first identity's approval. The product's rules come from the
 * `capacitylens.admission_rules` binding the callbacks provider registers. They are resolved when
 * a callback runs, never while the container builds admission.
 */
export default defineConfig((app) => {
  const admissionRules = () => app.container.make('capacitylens.admission_rules')
  return {
    ...(domains.length > 0 ? { domains: { allowed: domains } } : {}),
    approval: {
      required: true,
      authorize: {
        decide: async (actor, userId, context) => {
          const rules = await admissionRules()
          return rules.admissionAuthorize.decide(actor, userId, context)
        },
        list: async (actor, context) => {
          const rules = await admissionRules()
          return rules.admissionAuthorize.list(actor, context)
        },
        filterList: async (actor, records, context) => {
          const rules = await admissionRules()
          return rules.admissionAuthorize.filterList(actor, records, context)
        },
      },
    },
  }
})
