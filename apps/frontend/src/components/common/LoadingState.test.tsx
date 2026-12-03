import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ContentLoadingState, PageLoadingState } from './LoadingState'

describe('LoadingState', () => {
  it('renders a full-viewport main landmark with a spinner and calm loading label', () => {
    render(<PageLoadingState />)

    const main = screen.getByRole('main')
    const status = screen.getByRole('status')
    expect(main).toContainElement(status)
    expect(status).toHaveTextContent('Loading…')
    expect(status.querySelector('svg')).not.toBeNull()
  })

  it('announces a stage-specific status for assistive tech while keeping the visible label steady', () => {
    render(<PageLoadingState statusLabel="Checking your session…" />)

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Checking your session…')
    expect(status.querySelector('[aria-hidden="true"]')).toHaveTextContent('Loading…')
    expect(status.querySelector('.sr-only')).toHaveTextContent('Checking your session…')
  })

  it('renders a centered content-area loader without nesting a second main landmark', () => {
    render(<ContentLoadingState />)

    expect(screen.queryByRole('main')).not.toBeInTheDocument()
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading…')
    expect(status.querySelector('svg')).not.toBeNull()
  })

  it('keeps the JavaScript-disabled notice strictly inside <noscript> in index.html', () => {
    const html = readFileSync(resolve(import.meta.dirname, '../../../index.html'), 'utf8')
    const withoutNoscript = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')

    expect(withoutNoscript).toContain('href="/boot-loader.css"')
    expect(withoutNoscript).toContain('class="cl-boot-loader"')
    expect(withoutNoscript).not.toMatch(/JavaScript/i)
    expect(html).toMatch(/<noscript>[\s\S]*CapacityLens requires JavaScript[\s\S]*<\/noscript>/)
  })

  it('keeps boot-loader colours off shared elements, because the sheet stays linked after React mounts', () => {
    const css = readFileSync(
      resolve(import.meta.dirname, '../../../public/boot-loader.css'),
      'utf8'
    )
    const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    const colouredSelectors = rules
      .filter(([, , declarations]) => /(^|[;\s])(background|color)\s*:/.test(declarations ?? ''))
      .map(([, selector]) => selector?.trim())

    expect(colouredSelectors.length).toBeGreaterThan(0)
    for (const selector of colouredSelectors) expect(selector).toMatch(/\.cl-boot-loader/)
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.cl-boot-loader__spinner\s*\{\s*animation: none;/
    )
  })
})
