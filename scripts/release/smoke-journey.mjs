import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const credentials = { email: 'bruce@wayne.example', password: 'release-smoke-password-2026' }
// The server restarts during the journey. Do not reuse sockets to the process it replaced.
const json = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  'connection': 'close',
}

function cookiesOf(response) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0])
    .join('; ')
}

/**
 * Drives a fresh, disposable installation over HTTP: the operator bootstrap link creates the first
 * identity, that identity sets up the company and books a person, and all of it survives a restart.
 *
 * `ace(...args)` runs an operator command in the installation and returns its `status` and
 * `output`; `restart()` replaces the running server and returns once the new one is ready.
 */
export async function runSmokeJourney({ baseUrl, ace, restart }) {
  const send = (path, { body, headers, ...options } = {}) =>
    fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { ...json, ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })

  async function signIn() {
    const response = await send('/api/v1/auth/session', { method: 'POST', body: credentials })
    assert.equal(response.status, 200, 'Sign-in failed')
    return cookiesOf(response)
  }

  const bootstrap = ace('admission:bootstrap', credentials.email)
  // A failed run may still have printed the one-time link; never copy it into CI logs.
  assert.equal(bootstrap.status, 0, bootstrap.output.replace(/https?:\/\/\S+/g, '<redacted link>'))
  const setupLink = /"url":"([^"]+)"/.exec(bootstrap.output)?.[1]
  assert.ok(setupLink, 'The bootstrap command printed no setup link.')
  const token = new URLSearchParams(new URL(setupLink).hash.slice(1)).get('token')
  assert.ok(token, 'The bootstrap link contains no invitation token.')

  const signUp = await send('/api/v1/invitations/acceptance', {
    method: 'POST',
    body: { token, name: 'Bruce Wayne', password: credentials.password },
  })
  assert.equal(signUp.status, 201, 'First-identity setup failed')

  const cookie = await signIn()
  const mode = await send('/api/v1/masquerade', { headers: { cookie } })
  assert.equal(mode.status, 200, 'Session context lookup failed')
  const { masqueradeToken } = (await mode.json()).data
  assert.ok(masqueradeToken, 'Session masquerade token is missing')
  const write = { cookie, 'X-Masquerade-Context': masqueradeToken }
  const company = await send('/api/v1/installation/company', {
    method: 'POST',
    headers: write,
    body: { name: 'Wayne Enterprises' },
  })
  assert.equal(company.status, 201, 'Company setup failed')

  async function readCompany(session) {
    const response = await send('/api/v1/companies', { headers: { cookie: session } })
    assert.equal(response.status, 200)
    const companies = (await response.json()).data
    return companies.find((row) => row.name === 'Wayne Enterprises' && row.role === 'owner')
  }
  const { id: companyId } = await readCompany(cookie)
  const planning = `/api/v1/companies/${companyId}/planning`
  const [resourceId, activityId, allocationId] = [randomUUID(), randomUUID(), randomUUID()]
  for (const intent of [
    {
      operation: 'resource.create',
      id: resourceId,
      fields: {
        kind: 'person',
        name: 'Diana Prince',
        jobTitle: 'Designer',
        avatarUrl: null,
        disciplineId: null,
        employmentType: 'permanent',
        engagement: 'studio',
        workingHoursPerDay: 8,
        workingDays: [1, 2, 3, 4, 5],
        halfDays: [],
        projectId: null,
        color: '#2d75da',
        isFavourite: false,
        firstAvailableDate: null,
        lastAvailableDate: null,
      },
    },
    {
      operation: 'catalogue.create',
      entity: {
        entity: 'activities',
        id: activityId,
        fields: { name: 'Studio', kind: 'internal', projectId: null, phaseId: null },
      },
    },
    {
      operation: 'allocation.create',
      allocation: {
        id: allocationId,
        resourceId,
        activityId,
        projectId: null,
        startDate: '2027-01-04',
        endDate: '2027-01-08',
        hoursPerDay: 6,
        status: 'confirmed',
      },
    },
  ]) {
    const saved = await send(`${planning}/mutations`, {
      method: 'POST',
      headers: write,
      body: { mutationId: randomUUID(), intent },
    })
    assert.equal(saved.status, 200, `${intent.operation} failed: ${await saved.text()}`)
  }

  await restart()

  const session = await signIn()
  assert.ok(await readCompany(session), 'The company did not survive a restart')
  const schedule = await send(planning, { headers: { cookie: session } })
  assert.equal(schedule.status, 200)
  assert.ok(
    (await schedule.text()).includes(allocationId),
    'The saved allocation did not survive a restart'
  )

  // Each forwarded client keeps its own sign-in budget behind a trusted proxy.
  const failedSignIn = async (client, email) => {
    const response = await send('/api/v1/auth/session', {
      method: 'POST',
      headers: { 'x-forwarded-for': client },
      body: { email, password: 'wrong-release-smoke-password' },
    })
    return response.status
  }
  let limited = false
  for (let attempt = 0; attempt < 20 && !limited; attempt += 1)
    limited = (await failedSignIn('203.0.113.10', `limit-${attempt}@wayne.example`)) === 429
  assert.ok(limited, 'Repeated failed sign-ins from one client were never limited')
  assert.notEqual(
    await failedSignIn('198.51.100.20', 'other-client@wayne.example'),
    429,
    "A second client shared the first client's sign-in budget"
  )
}
