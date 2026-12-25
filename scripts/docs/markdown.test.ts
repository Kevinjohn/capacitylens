import { describe, expect, it } from 'vitest'
import { headingAnchors, imageLightbox, siteLinks } from '../../specs/docs/src/markdown.ts'

type Node = Parameters<ReturnType<typeof headingAnchors>>[0]

const text = (value: string): Node => ({ type: 'text', value })
const element = (
  tagName: string,
  properties: Record<string, unknown>,
  ...children: Node[]
): Node => ({ type: 'element', tagName, properties, children })
const root = (...children: Node[]): Node => ({ type: 'root', children })

describe('published heading anchors', () => {
  const anchorsOf = (...headings: string[]) => {
    const tree = root(...headings.map((heading) => element('h2', {}, text(heading))))
    headingAnchors()(tree)
    return tree.children?.map(({ properties }) => properties?.id)
  }

  it.each([
    ['What’s next', 'what-s-next'],
    ["Why can't I find my name?", 'why-can-t-i-find-my-name'],
    ['1. Create the service', '_1-create-the-service'],
    ['Team & access', 'team-access'],
    ['Café \\ bar', 'cafe-bar'],
  ])('keeps the address of %j', (heading, anchor) => {
    expect(anchorsOf(heading)).toEqual([anchor])
  })

  it('numbers repeated headings', () => {
    expect(anchorsOf('Steps', 'Steps', 'Steps')).toEqual(['steps', 'steps-1', 'steps-2'])
  })

  it('uses an authored id and removes it from the visible heading', () => {
    const heading = element('h3', {}, text('Company details {#calendar}'))
    headingAnchors()(root(heading))
    expect(heading.properties?.id).toBe('calendar')
    expect(heading.children).toEqual([text('Company details')])
  })
})

describe('site links', () => {
  it.each([
    ['/', '/capacitylens/'],
    ['/#which-one-are-you', '/capacitylens/#which-one-are-you'],
    ['/admin/', '/capacitylens/admin/'],
    ['/using/faq', '/capacitylens/using/faq.html'],
    ['/using/settings#calendar', '/capacitylens/using/settings.html#calendar'],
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
