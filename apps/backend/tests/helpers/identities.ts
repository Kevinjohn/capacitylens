import type { ApiClient, ApiResponse } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import hash from '@adonisjs/core/services/hash'
import { randomUUID } from 'node:crypto'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import mail from '@adonisjs/mail/services/main'
import env from '#start/env'
import { DateTime } from 'luxon'
import { UserFactory } from '#database/factories/user_factory'
import User from '#models/user'

export const fixturePassword = 'fixture-password-2026'
const sessionCookieHeaders = new Map<string, string>()

/** Returns the exact session cookie header captured from a sign-in response. */
export function sessionCookieHeader(cookie: string) {
  return sessionCookieHeaders.get(cookie) ?? `adonis-session=${cookie}`
}

export function rememberSessionCookie(response: ApiResponse) {
  const cookie = response.cookie('adonis-session')?.value as string | undefined
  const setCookies = response.header('set-cookie')
  const cookieHeader = (Array.isArray(setCookies) ? setCookies : [setCookies])
    .find(
      (value): value is string => typeof value === 'string' && value.startsWith('adonis-session=')
    )
    ?.split(';', 1)[0]
  if (cookie && cookieHeader) sessionCookieHeaders.set(cookie, cookieHeader)
}

/**
 * Stores a factory-built identity without the `User` creation hook, which admits only the first
 * identity before a company exists and needs the Account Kit transaction. Fixtures set up later
 * identities directly, so the hook's admission rule is not what they test.
 */
async function storeIdentity(attributes: Partial<User>) {
  const now = new Date().toISOString()
  const user = await UserFactory.merge({ createdAt: now, updatedAt: now, ...attributes }).make()
  await user.saveQuietly()
}

/**
 * Inserts an identity the way an accepted invitation leaves it: a password, and unless asked
 * otherwise a confirmed address and an admission approval.
 */
export async function createIdentity(
  email: string,
  options: { name?: string; password?: string; verified?: boolean; admitted?: boolean } = {}
) {
  const id = randomUUID()
  const verified = options.verified ?? true
  await storeIdentity({
    id,
    email,
    displayName: options.name ?? email.split('@')[0],
    password: await hash.make(options.password ?? fixturePassword),
    emailVerifiedAt: verified ? DateTime.now() : null,
    unverifiedEmail: verified ? null : email,
  })
  if (options.admitted ?? true) {
    await admission.operator.grantInvitation({ email, role: 'viewer' })
    await admission.operator.approve({ email })
  }
  return id
}

/**
 * Signs in through the public route and returns the session cookie and its raw header. Only for
 * specs whose subject is the sign-in or the session it creates; every other spec signs a user in
 * with `loginAs`.
 */
export async function signInThroughRoute(
  client: ApiClient,
  email: string,
  password = fixturePassword
) {
  const response = await client
    .visit('api.session.store')
    .header('sec-fetch-site', 'same-origin')
    .json({ email, password })
    .send()
  response.assertStatus(200)
  const cookie = response.cookie('adonis-session')?.value as string | undefined
  const setCookies = response.header('set-cookie')
  const cookieHeader = (Array.isArray(setCookies) ? setCookies : [setCookies])
    .find(
      (value): value is string => typeof value === 'string' && value.startsWith('adonis-session=')
    )
    ?.split(';', 1)[0]
  if (!cookie || !cookieHeader) throw new Error('Sign-in did not create a session.')
  sessionCookieHeaders.set(cookie, cookieHeader)
  const userId = String((response.body().data as { user: { id: string } }).user.id)
  return { cookie, cookieHeader, userId }
}

/** Removes every identity; sign-ins, tokens and memberships cascade with their users. */
export async function clearIdentities() {
  await db.from('account_admissions').delete()
  await db.from('account_invitations').delete()
  await db.from('adonis_sessions').delete()
  await db.from('memberships').delete()
  await db.from('users').delete()
}

/**
 * Creates a confirmed, admitted identity and returns the response of its first sign-in through the
 * public route. Only for specs whose subject is that sign-in or its session.
 */
export async function signUpAndInThroughRoute(
  client: ApiClient,
  details: { email: string; password: string; name: string }
) {
  await createIdentity(details.email, { name: details.name, password: details.password })
  const response = await client
    .visit('api.session.store')
    .header('sec-fetch-site', 'same-origin')
    .json({ email: details.email, password: details.password })
    .send()
  rememberSessionCookie(response)
  return response
}

/** Creates a confirmed, admitted identity and returns its user, to sign in with `loginAs`. */
export async function createUser(details: { email: string; password: string; name: string }) {
  return User.findOrFail(
    await createIdentity(details.email, { name: details.name, password: details.password })
  )
}

/** Records an Account Kit sign-in row for `userId`, creating that identity when it is absent. */
export async function fixtureSession(userId: string, expiresAt = '2999-01-01T00:00:00.000Z') {
  if (!(await db.from('users').where('id', userId).first())) {
    await storeIdentity({
      id: userId,
      email: `${userId}@wayne.example`,
      displayName: userId,
      password: null,
      emailVerifiedAt: DateTime.now(),
    })
  }
  const now = new Date().toISOString()
  const [id] = await db.table('account_sessions').insert({
    user_id: userId,
    handle_hash: randomUUID().replaceAll('-', '').padEnd(64, '0'),
    created_at: now,
    last_seen_at: now,
    expires_at: expiresAt,
  })
  return Number(id)
}

/** The proof token in an Account Kit action link. */
export function linkToken(url: string) {
  const parsed = new URL(url)
  if (parsed.pathname === '/invitation') {
    const token = new URLSearchParams(parsed.hash.slice(1)).get('token')
    if (token && !parsed.search) return token
    throw new Error('Expected the invitation bearer in the link fragment.')
  }
  if (parsed.pathname.startsWith('/invitation/')) {
    throw new Error('Expected the fixed invitation landing path.')
  }
  return parsed.searchParams.get('token') ?? parsed.pathname.split('/').filter(Boolean).at(-1)!
}

/** Issues the operator bootstrap invitation and returns its token, as the install command does. */
export async function bootstrapInvitation(email: string) {
  const { url } = await admission.operator.bootstrap({ email, role: 'viewer' })
  if (!url) throw new Error('Bootstrap did not print a link.')
  return linkToken(url)
}

let activeCaptureRelease: (() => void) | undefined

/**
 * Restores the mail capture a test left active. The suite calls it after every test, because a
 * test that times out never reaches the end of its body, where `using` disposes the capture.
 */
export function releaseMailCapture() {
  activeCaptureRelease?.()
}

/**
 * Stubs mail delivery with AdonisJS `mail.fake()` and reads the links the Kit sends. Declare it
 * with `using`: disposing it restores the mailer and `CAPACITYLENS_MAIL_HOST`.
 */
export function captureMail() {
  const fake = mail.fake()
  const host = env.get('CAPACITYLENS_MAIL_HOST')
  env.set('CAPACITYLENS_MAIL_HOST', 'mail.wayne.example')
  // Restores once, and only while this is still the active capture: a test that timed out was
  // released by the suite, and its late dispose must not end a later test's capture.
  const release = () => {
    if (activeCaptureRelease !== release) return
    activeCaptureRelease = undefined
    mail.restore()
    env.set('CAPACITYLENS_MAIL_HOST', host ?? '')
  }
  activeCaptureRelease = release
  const to = (address: string) =>
    [...fake.messages.sent(), ...fake.messages.queued()].filter((message) => message.hasTo(address))
  return {
    /** The fake mailer itself; `mail.restore()` discards it, with anything a test set on it. */
    mailer: fake,
    count: (address: string) => to(address).length,
    tokenFor(address: string) {
      const message = to(address).at(-1)
      if (!message) throw new Error(`No mail was sent to ${address}.`)
      const { text, html } = message.toJSON().message as { text?: string; html?: string }
      const url = /https?:\/\/[^\s"'<>]+/.exec(text ?? html ?? '')?.[0]
      if (!url) throw new Error(`The mail to ${address} carries no link.`)
      return linkToken(url.replaceAll('&amp;', '&'))
    },
    [Symbol.dispose]: release,
  }
}

/** Awaits a request and asserts its status. */
export async function expectStatus(
  request: Promise<{ assertStatus(status: number): void }>,
  status: number
) {
  const response = await request
  response.assertStatus(status)
}
