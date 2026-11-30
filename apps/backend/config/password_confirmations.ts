import app from '@adonisjs/core/services/app'
import { defineConfig } from '@kevinjohn/adonisjs-confirm-action-with-password'

export default defineConfig({
  /**
   * Who may confirm which action comes from the `capacitylens.password_confirmation_rules` binding
   * the callbacks provider registers. It is resolved when a confirmation is checked, never while
   * this config loads.
   */
  authorize: async (context, request) => {
    const rules = await app.container.make('capacitylens.password_confirmation_rules')
    return rules.authorizePasswordConfirmation(context, request)
  },
})
