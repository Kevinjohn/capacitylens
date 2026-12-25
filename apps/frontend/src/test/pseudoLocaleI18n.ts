import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { compile } from '@inlang/paraglide-js'
import { createI18nRuntime } from '@/i18n/runtime'
import type { ParaglideLocaleRuntime } from '@/i18n/runtime'

export type PseudoLocale = 'en' | 'fr'

const I18N_PACKAGE_DIR = resolve(import.meta.dirname, '../../../../packages/i18n')
const PSEUDO_CACHE_ROOT = join(I18N_PACKAGE_DIR, 'node_modules', '.cache', 'capacitylens-i18n-test')

/**
 * Compile the real message catalogue alongside a deterministic pseudo-translated second locale
 * (`fr`) using the real Paraglide compiler, wrapped in the real reactive i18n runtime.
 */
export async function compilePseudoLocaleI18n() {
  await mkdir(PSEUDO_CACHE_ROOT, { recursive: true })
  const workDir = await mkdtemp(join(PSEUDO_CACHE_ROOT, 'run-'))
  const cleanup = async () => {
    await rm(workDir, { recursive: true, force: true })
  }

  try {
    const projectDir = join(workDir, 'project.inlang')
    const messagesDir = join(workDir, 'messages')
    const outDir = join(workDir, 'dist')

    await mkdir(projectDir, { recursive: true })
    await mkdir(messagesDir, { recursive: true })

    const sourcePath = join(I18N_PACKAGE_DIR, 'messages', 'en.json')
    const sourceJson = await readFile(sourcePath, 'utf8')
    const enMessages = JSON.parse(sourceJson) as Record<string, unknown>
    const pseudoMessages = Object.fromEntries(
      Object.entries(enMessages).map(([key, value]) => [
        key,
        key === '$schema' || typeof value !== 'string' ? value : `[fr] ${value}`,
      ])
    )

    await writeFile(join(messagesDir, 'en.json'), sourceJson)
    await writeFile(join(messagesDir, 'fr.json'), JSON.stringify(pseudoMessages, null, 2))
    await writeFile(
      join(projectDir, 'settings.json'),
      JSON.stringify(
        {
          '$schema': 'https://inlang.com/schema/project-settings',
          'baseLocale': 'en',
          'locales': ['en', 'fr'],
          'modules': [
            join(I18N_PACKAGE_DIR, 'node_modules/@inlang/plugin-message-format/dist/index.js'),
            join(I18N_PACKAGE_DIR, 'node_modules/@inlang/plugin-m-function-matcher/dist/index.js'),
          ],
          'plugin.inlang.messageFormat': {
            pathPattern: './messages/{locale}.json',
          },
        },
        null,
        2
      )
    )

    await compile({
      project: projectDir,
      outdir: outDir,
      strategy: ['globalVariable', 'baseLocale'],
      outputStructure: 'locale-modules',
      emitGitIgnore: false,
      emitPrettierIgnore: false,
      emitReadme: false,
    })

    const runtimeModule = (await import(
      /* @vite-ignore */ join(outDir, 'runtime.js')
    )) as ParaglideLocaleRuntime<PseudoLocale>
    const messagesModule = (await import(/* @vite-ignore */ join(outDir, 'messages.js'))) as {
      m: typeof import('@capacitylens/i18n/messages').m
    }

    const i18n = {
      m: messagesModule.m,
      createI18nRuntime,
      ...createI18nRuntime<PseudoLocale>({
        runtime: runtimeModule,
        dateLocales: { en: 'en-GB', fr: 'fr-FR' },
        languageLabels: { en: 'English', fr: 'Français' },
      }),
    }

    return { i18n, cleanup }
  } catch (error) {
    await cleanup()
    throw error
  }
}
