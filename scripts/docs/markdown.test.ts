import { describe, expect, it } from 'vitest'
import { siteLinks } from '../../specs/docs/src/markdown.ts'

type Node = Parameters<ReturnType<typeof siteLinks>>[0]

const element = (
  tagName: string,
  properties: Record<string, unknown>,
  ...children: Node[]
): Node => ({ type: 'element', tagName, properties, children })
const root = (...children: Node[]): Node => ({ type: 'root', children })

describe('site links', () => {
  it.each([
    ['/', '/capacitylens/'],
    ['/#which-one-are-you', '/capacitylens/#which-one-are-you'],
    ['/admin/', '/capacitylens/admin/'],
    ['/using/faq', '/capacitylens/using/faq.html'],
    ['/using/faq.md#top', '/capacitylens/using/faq.html#top'],
    ['/admin/index.md', '/capacitylens/admin/index.html'],
    ['/using/settings#company-details', '/capacitylens/using/settings.html#company-details'],
    ['./code-standards.md#tests', './code-standards.html#tests'],
    ['#steps', '#steps'],
    ['https://example.com/a.md', 'https://example.com/a.md'],
    ['//example.com/a', '//example.com/a'],
    ['mailto:docs@example.md', 'mailto:docs@example.md'],
  ])('serves %j as %j', (authored, served) => {
    const link = element('a', { href: authored })
    siteLinks()(root(link))
    expect(link.properties).toEqual({ href: served })
  })
})
