import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8')

test('the service unit runs the clone with the system Node and the root-only environment', async () => {
  const unit = await read('packaging/release/capacitylens.service')
  for (const line of [
    'User=capacitylens',
    'WorkingDirectory=/opt/capacitylens/apps/backend/build',
    'EnvironmentFile=/etc/capacitylens.env',
    'Environment=NODE_ENV=production',
    'ExecStart=/usr/bin/env node /opt/capacitylens/apps/backend/build/bin/server.js',
    'TimeoutStopSec=30',
    'Restart=on-failure',
  ]) {
    assert.match(unit, new RegExp(`^${line.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`, 'm'), line)
  }
})

const headerValues = (conf) =>
  Object.fromEntries(
    [
      ...conf.matchAll(/^\s*add_header\s+(\S+)\s+(?:"([^"]*)"|'([^']*)'|(\S+))(?:\s+always)?;/gm),
    ].map((match) => [match[1], match[2] ?? match[3] ?? match[4]])
  )

test("the native nginx site's security headers, caching and limits stay intact", async () => {
  const site = await read('packaging/release/capacitylens.nginx.conf')
  const expected = {
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': '$capacitylens_cache_control',
    // nginx serves the web app itself, so the TLS site sends the backend's HSTS value.
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  }
  assert.deepEqual(headerValues(site), expected)

  // The nginx site matches backend config/static.ts on hashed assets, root boot files, and 404s.
  const siteMap = site.match(
    /map\s+"\$status:\$uri"\s+\$capacitylens_cache_control\s*\{([^}]+)\}/
  )?.[1]
  assert.ok(siteMap, 'The nginx site must define the Cache-Control map.')
  const mapRules = [...siteMap.matchAll(/"~\*?\^(\(\?:200\|304\):[^"]+)"\s+"([^"]+)";/g)].map(
    (match) => ({
      matcher: new RegExp(`^${match[1]}`, match[0].startsWith('"~*') ? 'i' : ''),
      value: match[2],
    })
  )
  // Every line of the map is either its default or a rule this test resolves.
  const siteDefault = siteMap.match(/^\s*default\s+"([^"]+)";$/m)?.[1]
  assert.ok(siteDefault, 'The Cache-Control map must declare a default.')
  assert.equal(mapRules.length + 1, siteMap.match(/;$/gm)?.length)
  const resolveSiteCache = (status, uri) =>
    mapRules.find(({ matcher }) => matcher.test(`${status}:${uri}`))?.value ?? siteDefault
  for (const [status, uri, expectedHeader] of [
    [200, '/assets/app-deadbeef.js', 'public, max-age=31536000, immutable'],
    [304, '/assets/app-deadbeef.css', 'public, max-age=31536000, immutable'],
    [200, '/theme-init.js', 'no-cache'],
    [304, '/boot-loader.css', 'no-cache'],
    [200, '/no-script.css', 'no-cache'],
    [200, '/favicon.svg', 'no-cache'],
    [200, '/index.html', 'no-store'],
    [200, '/projects', 'no-store'],
    [404, '/missing.js', 'no-store'],
    [200, '/api/v1/session', 'no-store'],
    [200, '/health/ready', 'no-store'],
  ]) {
    assert.equal(resolveSiteCache(status, uri), expectedHeader, `${status}:${uri}`)
  }

  // The site sends HSTS and the cross-origin policies once and drops the backend's copies from every
  // proxied location, none of which may declare a proxy_hide_header that would stop inheritance.
  assert.equal(site.match(/add_header Strict-Transport-Security /g)?.length, 1)
  assert.equal(site.match(/add_header Cross-Origin-Embedder-Policy /g)?.length, 1)
  assert.equal(site.match(/add_header Cross-Origin-Opener-Policy /g)?.length, 1)
  assert.equal(site.match(/add_header Cross-Origin-Resource-Policy /g)?.length, 1)
  const tlsServer = site.slice(site.indexOf('listen 443 ssl;'))
  const beforeLocations = (conf) => conf.slice(0, conf.search(/^\s*location /m))
  const serverLevel = beforeLocations(tlsServer)
  assert.match(serverLevel, /^\s*proxy_hide_header Strict-Transport-Security;$/m)
  assert.match(serverLevel, /^\s*proxy_hide_header Cross-Origin-Embedder-Policy;$/m)
  assert.match(serverLevel, /^\s*proxy_hide_header Cross-Origin-Opener-Policy;$/m)
  assert.match(serverLevel, /^\s*proxy_hide_header Cross-Origin-Resource-Policy;$/m)
  for (const [, body] of tlsServer.matchAll(/location [^{]+\{([^}]*)\}/g))
    assert.doesNotMatch(body, /proxy_hide_header/)
  assert.match(serverLevel, /^\s*charset utf-8;$/m)
  assert.match(site, /client_max_body_size 2m;/)
  // Only the import routes, which carry a whole company export, allow more.
  const larger = [...site.matchAll(/location ([^{]+)\{[^}]*client_max_body_size 21m;/g)]
  assert.deepEqual(
    larger.map((match) => match[1].trim()),
    ['= /api/v1/import', '= /api/v1/import/preview']
  )
  assert.match(site, /root \/opt\/capacitylens\/apps\/backend\/build\/public;/)
  const tls = site.slice(site.indexOf('listen 443 ssl;'))
  const health = tls.match(/location \^~ \/health\/ \{([^}]*)\}/)?.[1]
  assert.ok(health, 'Health routes must be proxied to the backend.')
  assert.match(health, /proxy_pass http:\/\/127\.0\.0\.1:8787;/)
  assert.doesNotMatch(health, /try_files|add_header/)
  const appRoutes = tls.match(/location \/ \{([^}]*)\}/)?.[1]
  assert.ok(
    appRoutes,
    'SPA HTML routes must be proxied to the backend for default-language stamping.'
  )
  assert.match(appRoutes, /proxy_pass http:\/\/127\.0\.0\.1:8787;/)
  assert.doesNotMatch(appRoutes, /try_files|add_header/)
  assert.match(site, /proxy_read_timeout 130s;/)
  const plain = site.match(/server \{\s*listen 80;([\s\S]*?)\n\}/)?.[1]
  assert.ok(plain, 'The plain-HTTP server must exist.')
  assert.match(plain, /location \/ \{\s*return 301 https:\/\/\$host\$request_uri;\s*\}/)
  // API and health clients are refused over plain HTTP rather than redirected.
  assert.match(plain, /location \^~ \/api\/ \{\s*return 421;\s*\}/)
  assert.match(plain, /location \^~ \/health\/ \{\s*return 421;\s*\}/)
})

test('the Caddy example sends one HSTS header on every HTTPS response', async () => {
  const caddyfile = await read('packaging/release/Caddyfile.example')
  assert.deepEqual(caddyfile.match(/^\s*header\s.*$/gm), [
    '\theader Strict-Transport-Security "max-age=31536000; includeSubDomains"',
  ])
  // The server sends the same value; dropping its copy keeps a single header on proxied responses.
  assert.match(
    caddyfile,
    /reverse_proxy 127\.0\.0\.1:8787 \{\s*header_down -Strict-Transport-Security\s*\}/
  )
})
