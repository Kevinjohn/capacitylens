import { describe, expect, it } from 'vitest'
import { imageLightbox, siteLinks } from '../../specs/docs/src/markdown.ts'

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
    ['/using/settings#company-details', '/capacitylens/using/settings.html#company-details'],
    ['./code-standards.md#tests', './code-standards.html#tests'],
    ['#steps', '#steps'],
  ])('serves %j as %j', (authored, served) => {
    const link = element('a', { href: authored })
    siteLinks()(root(link))
    expect(link.properties).toEqual({ href: served })
  })

  it('opens other sites in a new tab', () => {
    const link = element('a', { href: 'https://example.com/a.md' })
    siteLinks()(root(link))
    expect(link.properties).toEqual({
      href: 'https://example.com/a.md',
      target: '_blank',
      rel: 'noreferrer',
    })
  })
})

describe('image lightbox', () => {
  it('leaves a linked image inline, because its click already means something', () => {
    const image = element('img', { src: 'a.png' })
    const tree = root(element('a', { href: '/' }, image))
    imageLightbox()(tree)
    expect(tree).toEqual(root(element('a', { href: '/' }, image)))
  })
})
