import { isPrivatePeer } from '@kevinjohn/adonisjs-origin-guard'
import { publicOrigin } from '#config/public_origin'
import env from '#start/env'
import { defineConfig } from '@adonisjs/core/http'
import proxyAddr from 'proxy-addr'

function trustedProxies(setting: 'off' | 'loopback' | 'private' | string[]) {
  if (Array.isArray(setting)) return proxyAddr.compile(setting)
  switch (setting) {
    case 'off':
      return () => false
    case 'loopback':
      return undefined
    case 'private':
      return isPrivatePeer
  }
}

export const http = defineConfig({
  requestTimeout: 30_000,
  timeout: 30_000,
  generateRequestId: true,
  allowMethodSpoofing: false,
  useAsyncLocalStorage: false,

  /**
   * Forwarded client address and protocol headers are trusted only when the operator enables them:
   * from loopback (the framework default), with `private` also from private-network peers such as
   * the packaged nginx on the Compose network, or from exactly the listed addresses and ranges.
   * Otherwise no peer is trusted.
   */
  trustProxy: trustedProxies(env.get('CAPACITYLENS_TRUST_PROXY_HEADERS')),

  router: {
    matcher: 'tree',
  },

  redirect: {
    forwardQueryString: true,
  },

  cookie: {
    domain: '',
    path: '/',
    maxAge: '2h',
    httpOnly: true,
    secure: publicOrigin.secure,
    sameSite: 'lax',
  },
})
