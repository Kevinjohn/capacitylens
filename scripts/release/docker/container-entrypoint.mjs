import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEMO_EMAIL = 'admin@admin.admin'
const DEFAULT_DEMO_PASSWORD = 'capacitylens-demo-2026'

/**
 * Build the disposable demo environment for `CAPACITYLENS_DEMO=1` container runs.
 * Refuses to run when a persistent database path is configured so demo seeding never touches real data.
 */
export function buildDemoEnvironment(baseEnv, backendDir, demoId = randomBytes(6).toString('hex')) {
  if (baseEnv.CAPACITYLENS_DB && baseEnv.CAPACITYLENS_DB.trim() !== '') {
    throw new Error(
      'Refusing CAPACITYLENS_DEMO=1: unset CAPACITYLENS_DB so demo mode uses disposable storage.'
    )
  }
  const port = baseEnv.PORT && baseEnv.PORT.trim() !== '' ? baseEnv.PORT.trim() : '8787'
  const demoDir = join(backendDir, 'tmp', `demo-l0-${demoId}`)
  const databasePath = join(demoDir, '.demo.db')
  const password =
    baseEnv.CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD &&
    baseEnv.CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD.trim() !== ''
      ? baseEnv.CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD
      : DEFAULT_DEMO_PASSWORD
  const publicUrl =
    baseEnv.CAPACITYLENS_PUBLIC_URL && baseEnv.CAPACITYLENS_PUBLIC_URL.trim() !== ''
      ? baseEnv.CAPACITYLENS_PUBLIC_URL.trim()
      : `http://localhost:${port}`
  const appKey =
    baseEnv.APP_KEY && baseEnv.APP_KEY.trim() !== ''
      ? baseEnv.APP_KEY
      : randomBytes(24).toString('base64url')

  return {
    demoDir,
    databasePath,
    port,
    email: DEMO_EMAIL,
    password,
    publicUrl,
    env: {
      ...baseEnv,
      NODE_ENV: 'development',
      HOST: baseEnv.HOST && baseEnv.HOST.trim() !== '' ? baseEnv.HOST : '0.0.0.0',
      PORT: port,
      LOG_LEVEL: baseEnv.LOG_LEVEL && baseEnv.LOG_LEVEL.trim() !== '' ? baseEnv.LOG_LEVEL : 'info',
      APP_KEY: appKey,
      APP_URL: publicUrl,
      CAPACITYLENS_PUBLIC_URL: publicUrl,
      CAPACITYLENS_DB: databasePath,
      CAPACITYLENS_CREATE_ADMIN_ADMIN: '1',
      CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: password,
      CAPACITYLENS_BACKUP_DIR: '',
      CAPACITYLENS_MAIL_HOST: '',
      CAPACITYLENS_MAIL_PORT: '',
      CAPACITYLENS_MAIL_USER: '',
      CAPACITYLENS_MAIL_PASSWORD: '',
      CAPACITYLENS_MAIL_FROM: '',
    },
  }
}

function runStep(command, args, options) {
  return new Promise((resolveStep, rejectStep) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options })
    child.on('error', rejectStep)
    child.on('exit', (code, signal) => {
      if (signal) rejectStep(new Error(`${command} ${args.join(' ')} terminated by ${signal}`))
      else if (code !== 0)
        rejectStep(new Error(`${command} ${args.join(' ')} exited with code ${code}`))
      else resolveStep()
    })
  })
}

function runServer(command, args, options) {
  return new Promise((resolveServer, rejectServer) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options })
    const forward = (signal) => {
      if (!child.killed) child.kill(signal)
    }
    process.on('SIGINT', forward)
    process.on('SIGTERM', forward)
    const detach = () => {
      process.off('SIGINT', forward)
      process.off('SIGTERM', forward)
    }
    child.on('error', (error) => {
      detach()
      rejectServer(error)
    })
    child.on('exit', (code, signal) => {
      detach()
      if (signal) {
        process.kill(process.pid, signal)
        return
      }
      resolveServer(code ?? 0)
    })
  })
}

/** Run pre-start migrations (or disposable demo setup) and launch the CapacityLens server. */
export async function runContainerEntrypoint(
  backendDir = dirname(fileURLToPath(import.meta.url)),
  baseEnv = process.env
) {
  const demoMode = baseEnv.CAPACITYLENS_DEMO === '1' || baseEnv.CAPACITYLENS_DEMO === 'true'
  if (demoMode) {
    const demo = buildDemoEnvironment(baseEnv, backendDir)
    await mkdir(demo.demoDir, { recursive: true })
    try {
      await runStep(
        process.execPath,
        ['ace.js', 'migration:run', '--force', '--no-schema-generate'],
        {
          cwd: backendDir,
          env: demo.env,
        }
      )
      await runStep(process.execPath, ['ace.js', 'demo:prepare'], {
        cwd: backendDir,
        env: demo.env,
      })
      await runStep(process.execPath, ['ace.js', 'demo:seed'], {
        cwd: backendDir,
        env: demo.env,
      })
      console.log(
        [
          '',
          'CapacityLens disposable demo is ready:',
          `  URL:      ${demo.publicUrl}`,
          `  Email:    ${demo.email}`,
          `  Password: ${demo.password}`,
          '',
        ].join('\n')
      )
      return await runServer(process.execPath, ['bin/server.js'], {
        cwd: backendDir,
        env: demo.env,
      })
    } finally {
      await rm(demo.demoDir, { recursive: true, force: true })
    }
  }

  await runStep(process.execPath, ['ace.js', 'app:upgrade'], {
    cwd: backendDir,
    env: baseEnv,
  })
  return runServer(process.execPath, ['bin/server.js'], {
    cwd: backendDir,
    env: baseEnv,
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await runContainerEntrypoint()
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
