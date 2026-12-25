import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Inspect the built standalone site, which is what readers open. The site is not
// committed: run `pnpm run docs:build`, then `pnpm run docs:test`.

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SITE = join(ROOT, 'docs')

const htmlPages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return htmlPages(full)
    return entry.name.endsWith('.html') ? [full] : []
  })

const countOf = (haystack: string, needle: string) => haystack.split(needle).length - 1

const capture = (match: RegExpMatchArray, index: number): string => {
  const value = match[index]
  if (value === undefined) throw new Error(`Expected capture group ${index}`)
  return value
}

// The prose body only. Starlight renders navigation chrome around it that has no
// screenshots in it, and counting images there would make the coverage check noise.
const articleOf = (html: string) => {
  const start = html.indexOf('<main')
  const end = html.indexOf('</main>')
  return start === -1 || end === -1 ? '' : html.slice(start, end)
}

// The zoom plugin leaves an image alone when it is already inside a link, because
// its click already means something. Dropping links before counting keeps that
// supported pattern from failing the coverage check below.
const withoutLinks = (html: string) => html.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, '')

const pages = htmlPages(SITE).map((path) => {
  const html = readFileSync(path, 'utf8')
  return { name: path.slice(SITE.length + 1), html, article: articleOf(html) }
})

const withScreenshots = pages.filter((page) => page.article.includes('<img'))

describe('docs screenshots', () => {
  it('has a built site with screenshots to check', () => {
    expect(pages.length).toBeGreaterThan(0)
    // The walkthrough pages carry the screenshots; if this collapses, the checks
    // below would all pass vacuously.
    expect(withScreenshots.length).toBeGreaterThan(5)
  })

  it('makes every unlinked content screenshot zoomable', () => {
    const uncovered = withScreenshots
      .map((page) => {
        const unlinked = withoutLinks(page.article)
        return {
          name: page.name,
          images: countOf(unlinked, '<img'),
          zoomable: countOf(unlinked, '<starlight-image-zoom-zoomable>'),
        }
      })
      .filter((page) => page.images !== page.zoomable)

    expect(uncovered).toEqual([])
  })

  it('ships the script that opens them', () => {
    const inert = withScreenshots.filter(
      (page) => !/customElements\.define\([`'"]starlight-image-zoom[`'"]/.test(page.html)
    )
    expect(inert.map((page) => page.name)).toEqual([])
  })
})

describe('docs scripts', () => {
  it('ships the theme picker, and the copy button wherever there is code', () => {
    const missing = pages.filter(
      (page) =>
        !/customElements\.define\([`'"]starlight-theme-select[`'"]/.test(page.html) ||
        (page.html.includes('class="expressive-code"') && !page.html.includes('.clipboard'))
    )
    expect(missing.map((page) => page.name)).toEqual([])
  })

  it('inlines every script a page opened from disk needs', () => {
    // Browsers block module files and imports under file://. Search and the outline's highlighting
    // work only when served; anything else that is not inline would silently fail from disk.
    const servedOnly = /\ssrc="[^"]*\/(?:Search|(?:Mobile)?TableOfContents)\.astro_[^"/]*\.js"/
    const offenders = pages.flatMap((page) => {
      const scripts = [...page.html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
      const unloadable = scripts.filter(
        (match) =>
          (/\ssrc=/.test(capture(match, 1)) && !servedOnly.test(capture(match, 1))) ||
          /\bimport\b/.test(capture(match, 2))
      )
      return unloadable.length > 0 ? [{ name: page.name, count: unloadable.length }] : []
    })

    expect(offenders).toEqual([])
  })
})

describe('docs tables', () => {
  it('lets the keyboard focus each one, so wide content can be scrolled', () => {
    const tables = pages.flatMap((page) => page.html.match(/<table\b[^>]*>/g) ?? [])
    expect(tables.length).toBeGreaterThan(5)
    expect(tables.filter((tag) => !tag.includes('tabindex="0"'))).toEqual([])
  })
})

describe('docs build hygiene', () => {
  it('keeps generated HTML free of trailing whitespace', () => {
    const offenders = pages.filter((page) => /[^\S\r\n]+$/m.test(page.html))
    expect(offenders.map((page) => page.name)).toEqual([])
  })
})
