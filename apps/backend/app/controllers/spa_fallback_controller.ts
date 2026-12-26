import { readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import string from '@adonisjs/core/helpers/string'
import type { HttpContext } from '@adonisjs/core/http'
import { encodeUrl } from '@adonisjs/core/http/helpers'
import { m } from '@capacitylens/i18n/messages'
import { APP_NAME } from '@capacitylens/shared/brand'
import type { SupportedLanguage } from '@capacitylens/shared/types/entities'
import capacitylens from '#config/capacitylens'
import NotFoundException from '#exceptions/not_found_exception'

// A page address is single-slash segments of URL-safe characters. Only such an address is ever a
// redirect target, so a trailing-slash request cannot be answered with a link to another host.
const PAGE_ADDRESS = /^(?:\/[\w.~%-]+)+$/
const HTML_OPEN_TAG = /<html\b[^>]*>/i
const BOOT_LOADING_SLOT = /(<span\b[^>]*\bdata-boot-text="loading"[^>]*>)[\s\S]*?(<\/span>)/i
const NOSCRIPT_TITLE_SLOT = /(<h1\b[^>]*\bdata-boot-text="noscript-title"[^>]*>)[\s\S]*?(<\/h1>)/i
const NOSCRIPT_BODY_SLOT = /(<p\b[^>]*\bdata-boot-text="noscript-body"[^>]*>)[\s\S]*?(<\/p>)/i

export interface SpaShellText {
  loading: string
  noscriptTitle: string
  noscriptBody: string
}

let cachedProductionShell: { language: SupportedLanguage; promise: Promise<string> } | null = null

function resolveSpaShellText(defaultLanguage: SupportedLanguage): SpaShellText {
  const options = { locale: defaultLanguage }
  return {
    loading: m.boot_loading({}, options),
    noscriptTitle: m.boot_noscript_title({ app: APP_NAME }, options),
    noscriptBody: m.boot_noscript_body({ app: APP_NAME }, options),
  }
}

function replaceTextSlot(html: string, pattern: RegExp, value: string): string {
  const escaped = string.escapeHTML(value)
  return html.replace(pattern, (_match, open: string, close: string) => `${open}${escaped}${close}`)
}

/**
 * Stamp the installation's default language and localized pre-JS boot/noscript copy onto the SPA
 * shell document for first paint.
 */
export function renderSpaShellHtml(
  html: string,
  defaultLanguage: SupportedLanguage,
  text: SpaShellText = resolveSpaShellText(defaultLanguage)
): string {
  const safeLanguage = string.escapeHTML(defaultLanguage)
  const withRootLang = html.replace(
    HTML_OPEN_TAG,
    () => `<html lang="${safeLanguage}" data-default-language="${safeLanguage}">`
  )
  const withLoading = replaceTextSlot(withRootLang, BOOT_LOADING_SLOT, text.loading)
  const withNoscriptTitle = replaceTextSlot(withLoading, NOSCRIPT_TITLE_SLOT, text.noscriptTitle)
  return replaceTextSlot(withNoscriptTitle, NOSCRIPT_BODY_SLOT, text.noscriptBody)
}

/** Read and render the SPA shell, memoizing the in-flight read in production so disk is read once. */
export function readRenderedSpaShell(
  defaultLanguage: SupportedLanguage = capacitylens.defaultLanguage
): Promise<string> {
  if (app.inProduction && cachedProductionShell?.language === defaultLanguage) {
    return cachedProductionShell.promise
  }
  const load = readFile(app.publicPath('index.html'), 'utf8').then((template) =>
    renderSpaShellHtml(template, defaultLanguage)
  )
  if (app.inProduction) {
    const entry = { language: defaultLanguage, promise: load }
    cachedProductionShell = entry
    void load.catch(() => {
      if (cachedProductionShell === entry) cachedProductionShell = null
    })
  }
  return load
}

/** Serve the built SPA HTML shell with the installation's default language stamped on `<html>`. */
export async function serveSpaShell(response: HttpContext['response']) {
  let html: string
  try {
    html = await readRenderedSpaShell(capacitylens.defaultLanguage)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return response.notFound('Not found')
    }
    throw error
  }
  response.header('Cache-Control', 'no-store')
  response.type('text/html; charset=utf-8')
  return response.send(html)
}

/** Serves the SPA for any page address no other route matches (the history fallback). */
export default class SpaFallbackController {
  async handle({ request, response }: HttpContext) {
    const path = request.url().split('?', 1)[0]
    // A page address typed with a trailing slash opens the same page at the address without it.
    const page = path === '/' ? path : path.replace(/\/+$/, '')
    const lastSegment = page.slice(page.lastIndexOf('/') + 1)
    // An API address no route matches answers the one error body, like every other API error.
    if (path.startsWith('/api/')) throw new NotFoundException('Not found')
    if (
      path.startsWith('/assets/') ||
      lastSegment.includes('.') ||
      (page !== path && !PAGE_ADDRESS.test(page))
    ) {
      return response.notFound('Not found')
    }
    if (page !== path) {
      // The query string is forwarded as it arrived; the redirect helper would rewrite it.
      const raw = request.request.url ?? ''
      const target = `${page}${raw.includes('?') ? raw.slice(raw.indexOf('?')) : ''}`
      // The header and body the redirect helper writes, sent with the status's named helper.
      response.location(encodeUrl(target))
      return response.movedPermanently(`Redirecting to ${target}`)
    }
    return serveSpaShell(response)
  }
}
