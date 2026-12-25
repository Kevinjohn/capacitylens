import { expect, test } from '@playwright/test'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { masqueradeTokenHeaders } from './authTestKit'
import { selectShadOption } from './browserTestKit'

// This journey needs an empty native installation, independently of the shared role fixtures.
test('operator setup creates the first Owner, one company and its default client', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90_000)
  const backend = fileURLToPath(new URL('../apps/backend/', import.meta.url))
  expect(
    existsSync(join(backend, 'public/index.html')),
    'Build and sync the production SPA before this journey.'
  ).toBe(true)
  const scratch = mkdtempSync(join(tmpdir(), 'capacitylens-first-company-'))
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const port = (listener.address() as { port: number }).port
  await new Promise<void>((resolve, reject) =>
    listener.close((error) => (error ? reject(error) : resolve()))
  )
  const origin = `http://127.0.0.1:${port}`
  const environment = {
    ...process.env,
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: String(port),
    LOG_LEVEL: 'fatal',
    APP_KEY: 'first-company-browser-key-0123456789abcdef',
    APP_URL: origin,
    CAPACITYLENS_DB: join(scratch, 'native.db'),
    CAPACITYLENS_PUBLIC_URL: origin,
    CAPACITYLENS_CREATE_ADMIN_ADMIN: 'false',
    CAPACITYLENS_ALLOW_OPEN_SIGN_UP: 'true',
    CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: '',
    CAPACITYLENS_BACKUP_DIR: '',
    // Open sign-up needs mail; the closed port keeps every send on this machine.
    CAPACITYLENS_MAIL_HOST: '127.0.0.1',
    CAPACITYLENS_MAIL_PORT: '9',
    CAPACITYLENS_MAIL_USER: 'e2e',
    CAPACITYLENS_MAIL_PASSWORD: 'e2e-unreachable-mail',
    CAPACITYLENS_MAIL_FROM: 'e2e@capacitylens.dev',
  }
  let child: ReturnType<typeof spawn> | undefined
  try {
    const migrate = spawnSync(
      process.execPath,
      ['ace.js', 'migration:run', '--force', '--no-schema-generate'],
      {
        cwd: backend,
        env: environment,
        encoding: 'utf8',
        timeout: 30_000,
      }
    )
    expect(migrate.status, `${migrate.stdout}\n${migrate.stderr}`).toBe(0)
    // The operator prints the first-install link; the person who opens it becomes the Owner.
    const bootstrap = spawnSync(
      process.execPath,
      ['ace.js', 'admission:bootstrap', 'bruce@wayne.example'],
      { cwd: backend, env: environment, encoding: 'utf8', timeout: 30_000 }
    )
    expect(bootstrap.status, `${bootstrap.stdout}\n${bootstrap.stderr}`).toBe(0)
    const setupLink = /"url":"([^"]+)"/.exec(bootstrap.stdout)?.[1]
    expect(setupLink, 'the bootstrap command prints the setup link').toBeTruthy()
    child = spawn(process.execPath, ['--import=@poppinss/ts-exec', 'bin/server.ts'], {
      cwd: backend,
      env: environment,
      stdio: 'ignore',
    })
    await expect
      .poll(
        async () => {
          try {
            return (await fetch(`${origin}/health/ready`)).ok
          } catch {
            return false
          }
        },
        { timeout: 20_000 }
      )
      .toBe(true)
    await page.goto(origin)
    await expect(page.getByTestId('sign-in-setup-needed')).toBeVisible()
    await page.goto(setupLink!)
    await page.getByTestId('invite-name').fill('Bruce Wayne')
    await page.getByTestId('invite-password').fill('first-company-password-2026')
    await page.getByTestId('invite-submit').click()
    await expect(page.getByTestId('company-setup')).toBeVisible()
    const additionalIdentity = {
      name: 'Clark Kent',
      email: 'clark@wayne.example',
    }
    const prematureSignUp = await request.post(`${origin}/api/v1/auth/account`, {
      data: additionalIdentity,
      headers: { 'sec-fetch-site': 'same-origin' },
    })
    expect(prematureSignUp.status()).toBe(403)
    expect((await prematureSignUp.json()).errors[0].code).toBe('E_SIGN_UP_CLOSED')
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.getByLabel('Email', { exact: true }).fill('bruce@wayne.example')
    await page.getByLabel('Password', { exact: true }).fill('first-company-password-2026')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByTestId('company-setup')).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveCount(1)
    const companyName = page.getByLabel('Company name')
    await companyName.fill('𐐀'.repeat(100))
    await expect(companyName).toHaveValue('𐐀'.repeat(100))
    await companyName.fill('𐐀'.repeat(101))
    await page.getByRole('button', { name: 'Create company', exact: true }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(companyName).toHaveValue('𐐀'.repeat(101))
    await companyName.fill('Wayne Enterprises')
    await selectShadOption(page.getByRole('combobox', { name: 'Week starts on' }), '0')
    await selectShadOption(
      page.getByRole('combobox', { name: 'Time zone', exact: true }),
      'America/New_York'
    )
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.screenshot({
      path:
        process.env.CAPACITYLENS_SETUP_CAPTURE_PATH ??
        testInfo.outputPath('company_first_run_setup.png'),
    })
    await page.getByRole('button', { name: 'Create company', exact: true }).click()
    await expect(page.getByTestId('company-setup')).toHaveCount(0)
    await expect(page.getByTestId('app-sidebar')).toBeVisible()
    const companiesResponse = await page.request.get(`${origin}/api/v1/companies`)
    const companies = ((await companiesResponse.json()) as { data: { id: string; role: string }[] })
      .data
    expect(companies).toHaveLength(1)
    expect(companies[0]!.role).toBe('owner')
    const planning = await page.request.get(
      `${origin}/api/v1/companies/${encodeURIComponent(companies[0]!.id)}/planning`
    )
    const data = (await planning.json()).data.data
    expect(data.companies[0].name).toBe('Wayne Enterprises')
    expect(data.companies[0].weekStartsOn).toBe(0)
    expect(data.companies[0].timezone).toBe('America/New_York')
    expect(data.clients).toHaveLength(1)
    expect(data.clients[0].builtin).toBe(true)
    const duplicate = await page.request.post(`${origin}/api/v1/installation/company`, {
      data: { name: 'Stark Industries', weekStartsOn: 1, timeZone: 'Etc/GMT' },
      headers: await masqueradeTokenHeaders(page.request, undefined, origin),
    })
    expect(duplicate.status()).toBe(409)
    const permittedSignUp = await request.post(`${origin}/api/v1/auth/account`, {
      data: additionalIdentity,
      headers: { 'sec-fetch-site': 'same-origin' },
    })
    expect(permittedSignUp.status()).toBe(202)
    await page.reload()
    await expect(page.getByTestId('app-sidebar')).toBeVisible()
    await expect(page.getByTestId('company-setup')).toHaveCount(0)
  } finally {
    if (child && child.exitCode === null) {
      const exited = once(child, 'exit')
      child.kill('SIGTERM')
      const timer = setTimeout(() => child?.kill('SIGKILL'), 5_000)
      await exited.finally(() => clearTimeout(timer))
    }
    rmSync(scratch, { recursive: true, force: true })
  }
})
