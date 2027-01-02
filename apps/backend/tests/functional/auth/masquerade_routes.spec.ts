import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'
import ace from '@adonisjs/core/services/ace'
import { execCommand } from '#tests/helpers/auth/commands'

test.group('view-as route classification', () => {
  /** Each route line of `node ace masquerade:routes`, without column padding. */
  async function routeReport() {
    ace.ui.switchMode('raw')
    const command = await execCommand('masquerade:routes', [])
    command.assertSucceeded()
    return ace.ui.logger
      .getLogs()
      .flatMap((log) => log.message.split('\n'))
      .filter((line) => line.startsWith('  '))
      .map((line) => line.trim().replace(/\s+/g, ' '))
  }

  /**
   * Routes the package cannot classify. Each is public, or is about the signed-in person's own
   * account and carries `accountKitAccountBlocker`, which refuses it while a view-as mode is active.
   */
  const reviewedUnclassified = [
    'GET,HEAD /api/v1/auth/me [UNCLASSIFIED READ] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/auth/account [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/auth/session [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'DELETE /api/v1/auth/session [UNCLASSIFIED MUTATION]',
    'POST /api/v1/auth/password-reset/requests [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/auth/password-reset/preview [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'PUT /api/v1/auth/password-reset [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/auth/email-verification/preview [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'PUT /api/v1/auth/email-verification [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/invitations/preview [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/invitations/acceptance [UNCLASSIFIED MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'GET,HEAD /api/v1/masquerade [UNCLASSIFIED READ]',
    'GET,HEAD /api/v1/bootstrap [UNCLASSIFIED READ]',
    'GET,HEAD /health/live [UNCLASSIFIED READ]',
    'GET,HEAD /health/ready [UNCLASSIFIED READ]',
    'GET,HEAD /* [UNCLASSIFIED READ]',
  ]

  /** Member reads refused outright while a view-as mode is active. */
  const sensitiveReads = [
    'GET,HEAD /api/v1/companies/:companyId/planning/archive [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/companies/:companyId/planning/events [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/companies [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/companies/:companyId/getting-started [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/companies/:companyId/members [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/companies/:companyId/invitations [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/companies/:companyId/team [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/companies/:companyId/audit-events [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/admission [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/admission/requests [BUSINESS READ] (sensitive)',
    'GET,HEAD /api/v1/diagnostics [BUSINESS READ] (sensitive)',
  ]

  /** The view-as controls and authenticated own-account routes, which always run as the signed-in person. */
  const signedInPersonRoutes = [
    'POST /api/v1/auth/password-confirmation [RAW-GUARD BUSINESS MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'PUT /api/v1/auth/password [RAW-GUARD BUSINESS MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'PATCH /api/v1/auth/account [RAW-GUARD BUSINESS MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'DELETE /api/v1/auth/account [RAW-GUARD BUSINESS MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/auth/email-verification/requests [RAW-GUARD BUSINESS MUTATION] (account blocker AccountKitAccountBlocker registered)',
    'POST /api/v1/companies/:companyId/masquerade [RAW-GUARD BUSINESS MUTATION]',
    'DELETE /api/v1/masquerade [RAW-GUARD BUSINESS MUTATION]',
  ]

  test('every route keeps its reviewed view-as classification', async ({ assert }) => {
    const lines = await routeReport()
    const pick = (pattern: RegExp) => lines.filter((line) => pattern.test(line))

    assert.sameMembers(pick(/\[UNCLASSIFIED /), reviewedUnclassified)
    assert.sameMembers(pick(/\(sensitive\)$/), sensitiveReads)
    assert.sameMembers(pick(/\[RAW-GUARD /), signedInPersonRoutes)
    // Everything else is an unmarked member route; no route may allow writes under view-as.
    const memberRoutes = lines.filter(
      (line) =>
        !reviewedUnclassified.includes(line) &&
        !sensitiveReads.includes(line) &&
        !signedInPersonRoutes.includes(line)
    )
    assert.isAbove(memberRoutes.length, 0)
    for (const line of memberRoutes) assert.match(line, /\[BUSINESS (READ|MUTATION)\]$/)
    // The resourceful member route answers PUT and PATCH; both are refused under view-as.
    assert.include(
      memberRoutes,
      'PUT,PATCH /api/v1/companies/:companyId/members/:userId [BUSINESS MUTATION]'
    )
  })

  test('own-account routes carry the account blocker, and only sign-out is exempt', async ({
    assert,
  }) => {
    const blocked = Object.values(router.toJSON())
      .flat()
      .filter((route) =>
        [...route.middleware.all()].some(
          (entry) =>
            typeof entry === 'object' &&
            'name' in entry &&
            entry.name === 'accountKitAccountBlocker'
        )
      )
      .map((route) => `${route.methods.join(',')} ${route.pattern}`)
    const ownAccount = [...reviewedUnclassified, ...signedInPersonRoutes]
      .map((line) => line.split(' ').slice(0, 2).join(' '))
      .filter((route) => {
        const pattern = route.split(' ')[1]!
        return pattern.startsWith('/api/v1/auth/') || pattern.startsWith('/api/v1/invitations/')
      })
      .filter((route) => route !== 'DELETE /api/v1/auth/session')
    assert.sameMembers(blocked, ownAccount)
  })

  test('only the reviewed public and signed-in-person routes run outside the view-as guard', async () => {
    // `--verify` names a route by domain, methods and pattern, as `root GET,HEAD /health/live`.
    const reviewed = [...reviewedUnclassified, ...signedInPersonRoutes].map(
      (line) => `root ${line.split(' ').slice(0, 2).join(' ')}`
    )
    ace.ui.switchMode('raw')
    const command = await execCommand('masquerade:routes', [
      '--verify',
      ...reviewed.flatMap((route) => ['--allow-outside-effective', route]),
    ])
    command.assertSucceeded()
  })
})
