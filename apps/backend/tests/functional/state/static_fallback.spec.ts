import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { renderSpaShellHtml } from '#controllers/spa_fallback_controller'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readdir } from 'node:fs/promises'
import {
  resetAuthenticatedData,
  seedDataOwner,
  signedInAs,
} from '#tests/helpers/authenticated_data_fixture'
import { strictPolicy } from '#tests/helpers/state/http_responses'

test.group('static fallback', (group) => {
  group.setup(() => freshDatabase())
  test('serves the shell only for SPA routes', async ({ client, assert }) => {
    for (const path of [
      '/',
      '/clients',
      '/settings',
      '/schedule/week/2026-10-05',
      '/invitation/abc',
      '/reset-password/abc',
    ]) {
      // A redirect is not followed: the address asked for must itself answer with the shell.
      const response = await client.get(path).redirects(0)
      assert.equal(response.status(), 200, path)
      assert.isUndefined(response.header('set-cookie'), path)
      assert.include(response.header('content-type'), 'text/html')
      assert.equal(response.header('cache-control'), 'no-store')
      assert.equal(response.header('cross-origin-embedder-policy'), 'require-corp', path)
      assert.equal(response.header('content-security-policy'), strictPolicy)
      assert.equal(response.header('x-content-type-options'), 'nosniff')
      assert.equal(response.header('x-frame-options'), 'DENY')
      assert.include(response.text(), '<html lang="en" data-default-language="en">')
    }
  })

  test('renderSpaShellHtml stamps default language and escapes localized pre-JS boot and noscript text', ({
    assert,
  }) => {
    const template = [
      '<!doctype html>',
      '<html lang="en">',
      '<body>',
      '<span data-boot-text="loading">Loading&hellip;</span>',
      '<noscript>',
      '<h1 data-boot-text="noscript-title">CapacityLens requires JavaScript</h1>',
      '<p data-boot-text="noscript-body">Enable JS.</p>',
      '</noscript>',
      '</body></html>',
    ].join('\n')

    const rendered = renderSpaShellHtml(template, 'en')
    assert.include(rendered, '<html lang="en" data-default-language="en">')
    assert.include(rendered, '<span data-boot-text="loading">Loading…</span>')
    assert.include(
      rendered,
      '<h1 data-boot-text="noscript-title">CapacityLens requires JavaScript</h1>'
    )
    assert.include(
      rendered,
      '<p data-boot-text="noscript-body">JavaScript is disabled in this browser. Enable it for this site, then reload CapacityLens.</p>'
    )

    const localized = renderSpaShellHtml(template, 'fr' as never, {
      loading: 'Chargement $1 <script>…',
      noscriptTitle: 'CapacityLens & JavaScript',
      noscriptBody: 'Activez JavaScript pour $& CapacityLens.',
    })
    assert.include(localized, '<html lang="fr" data-default-language="fr">')
    assert.include(localized, '<span data-boot-text="loading">Chargement $1 &lt;script&gt;…</span>')
    assert.include(
      localized,
      '<h1 data-boot-text="noscript-title">CapacityLens &amp; JavaScript</h1>'
    )
    assert.include(
      localized,
      '<p data-boot-text="noscript-body">Activez JavaScript pour $&amp; CapacityLens.</p>'
    )
  })

  test('loading a public page leaves a signed-in API session alone', async ({ client, assert }) => {
    const { cookieHeader, userId } = await resetAuthenticatedData(client)
    const page = await client.get('/schedule').header('cookie', cookieHeader)
    page.assertStatus(200)
    assert.isUndefined(page.header('set-cookie'))

    const session = await client.visit('api.session.show').header('cookie', cookieHeader)
    session.assertStatus(200)
    assert.equal(session.body().data.user.id, userId)
  })

  test('does not turn missing files, directories, traversal, or APIs into the shell', async ({
    client,
    assert,
  }) => {
    for (const path of [
      '/sitemap.xml',
      '/robots.txt',
      '/missing.js',
      '/offline-worker.js',
      '/assets/missing.js',
      '/nested/missing.png',
      '/assets/',
      '/assets/..%2F..%2Fpackage.json',
    ]) {
      const response = await client.get(path)
      assert.equal(response.status(), 404, path)
      assert.isUndefined(response.header('set-cookie'), path)
      assert.notInclude(response.text(), '<!doctype html>')
    }
    const owner = await seedDataOwner(true)
    const api = await signedInAs(client.get('/api/v1/does-not-exist'), owner)
    assert.equal(api.status(), 404)
    assert.deepEqual(api.body(), { errors: [{ code: 'E_NOT_FOUND', message: 'Not found' }] })
    // An API address outside the versioned API is still answered as an API error, not plain text.
    const unversioned = await client.get('/api/v2/does-not-exist')
    assert.equal(unversioned.status(), 404)
    assert.deepEqual(unversioned.body(), {
      errors: [{ code: 'E_NOT_FOUND', message: 'Not found' }],
    })
  })

  test('opens a page whose address has a trailing slash at the address without it', async ({
    client,
    assert,
  }) => {
    for (const [path, location] of [
      ['/schedule/week/2026-10-05/', '/schedule/week/2026-10-05'],
      ['/clients/', '/clients'],
      ['/invitation/abc//', '/invitation/abc'],
      ['/schedule/?from=mail', '/schedule?from=mail'],
      ['/schedule/?x=1&x=2&flag&q=a+b', '/schedule?x=1&x=2&flag&q=a+b'],
    ]) {
      const response = await client.get(path).redirects(0)
      assert.equal(response.status(), 301, path)
      assert.isUndefined(response.header('set-cookie'), path)
      assert.equal(response.header('location'), location, path)
      assert.equal(response.header('content-type'), 'text/plain; charset=utf-8', path)
      assert.equal(response.text(), `Redirecting to ${location}`, path)
    }
    // The address is percent-encoded once in the header; the body names it as it arrived.
    const encoded = await client.get('/schedule/?q={a}%20b').redirects(0)
    assert.equal(encoded.status(), 301)
    assert.equal(encoded.header('location'), '/schedule?q=%7Ba%7D%20b')
    assert.equal(encoded.text(), 'Redirecting to /schedule?q={a}%20b')
  })

  test('never redirects a trailing slash to another host or outside the page addresses', async ({
    client,
    assert,
  }) => {
    for (const path of [
      '//intranet/',
      '//example.com/',
      '/schedule//week/',
      '/api/',
      '/assets/',
      '/nested/missing.png/',
    ]) {
      const response = await client.get(path).redirects(0)
      assert.equal(response.status(), 404, path)
      assert.isUndefined(response.header('location'), path)
    }
  })

  test('serves hashed assets as immutable, root boot assets as no-cache with ETag, and index.html as no-store', async ({
    client,
    assert,
  }) => {
    const assets = await readdir(app.publicPath('assets'))
    const asset = assets.find((name) => name.endsWith('.js'))
    assert.isString(asset)
    const response = await client.get(`/assets/${asset}`)
    assert.equal(response.status(), 200)
    assert.equal(response.header('cache-control'), 'public, max-age=31536000, immutable')
    assert.equal(response.header('content-security-policy'), strictPolicy)
    assert.equal(response.header('x-content-type-options'), 'nosniff')
    assert.equal(response.header('x-frame-options'), 'DENY')
    const etag = response.header('etag')
    assert.isString(etag)
    const revalidated = await client.get(`/assets/${asset}`).header('if-none-match', etag!)
    assert.equal(revalidated.status(), 304)
    assert.equal(revalidated.header('cache-control'), 'public, max-age=31536000, immutable')

    for (const path of ['/theme-init.js', '/boot-loader.css', '/no-script.css', '/favicon.svg']) {
      const rootFile = await client.get(path)
      assert.equal(rootFile.status(), 200, path)
      assert.equal(rootFile.header('cache-control'), 'no-cache', path)
      const rootEtag = rootFile.header('etag')
      assert.isString(rootEtag, path)
      const rootRevalidated = await client.get(path).header('if-none-match', rootEtag!)
      assert.equal(rootRevalidated.status(), 304, path)
      assert.equal(rootRevalidated.header('cache-control'), 'no-cache', path)
    }

    const htmlDocument = await client.get('/index.html')
    assert.equal(htmlDocument.status(), 200)
    assert.equal(htmlDocument.header('cross-origin-embedder-policy'), 'require-corp')
    assert.equal(htmlDocument.header('cache-control'), 'no-store')
    assert.include(htmlDocument.text(), '<html lang="en" data-default-language="en">')

    for (const alias of ['//', '//index.html', '/%2Findex.html', '/%69ndex.html', '/INDEX.HTML']) {
      const aliased = await client.get(alias).redirects(0)
      assert.equal(aliased.status(), 200, alias)
      assert.equal(aliased.header('cache-control'), 'no-store', alias)
      assert.include(aliased.text(), '<html lang="en" data-default-language="en">', alias)
    }

    const headRoot = await client.head('/').redirects(0)
    assert.equal(headRoot.status(), 200)
    assert.equal(headRoot.header('cache-control'), 'no-store')
    assert.include(headRoot.header('content-type'), 'text/html')
  })
})
