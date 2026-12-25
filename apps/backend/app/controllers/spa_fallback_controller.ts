import { readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import { encodeUrl } from '@adonisjs/core/http/helpers'
import type { SupportedLanguage } from '@capacitylens/shared/types/entities'
import capacitylens from '#config/capacitylens'
import NotFoundException from '#exceptions/not_found_exception'

// A page address is single-slash segments of URL-safe characters. Only such an address is ever a
// redirect target, so a trailing-slash request cannot be answered with a link to another host.
const PAGE_ADDRESS = /^(?:\/[\w.~%-]+)+$/
const HTML_OPEN_TAG = /<html\b[^>]*>/i

/** Stamp the installation's default language onto the SPA shell's root element for first paint. */
export function renderSpaShellHtml(html: string, defaultLanguage: SupportedLanguage): string {
  return html.replace(
    HTML_OPEN_TAG,
    `<html lang="${defaultLanguage}" data-default-language="${defaultLanguage}">`
  )
}

/** Serve the built SPA HTML shell with the installation's default language stamped on `<html>`. */
export async function serveSpaShell(response: HttpContext['response']) {
  const html = await readFile(app.publicPath('index.html'), 'utf8')
  response.header('Cache-Control', 'no-store')
  response.type('text/html; charset=utf-8')
  return response.send(renderSpaShellHtml(html, capacitylens.defaultLanguage))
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
