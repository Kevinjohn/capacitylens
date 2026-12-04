import { basename, relative } from 'node:path'
import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/static'

const PUBLIC_ASSET_SEGMENT = /^assets[/\\]/

export default defineConfig({
  enabled: true,
  etag: true,
  lastModified: true,
  dotFiles: 'ignore',
  headers(path) {
    if (PUBLIC_ASSET_SEGMENT.test(relative(app.publicPath(), path))) {
      return { 'Cache-Control': 'public, max-age=31536000, immutable' }
    }
    // Keep the HTML shell unstored so deploys take effect on the next navigation; small root boot
    // files (/theme-init.js, /boot-loader.css, /no-script.css, /favicon.svg) revalidate via ETag.
    return {
      'Cache-Control': basename(path).toLowerCase().endsWith('.html') ? 'no-store' : 'no-cache',
    }
  },
})
