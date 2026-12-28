import app from '@adonisjs/core/services/app'
import { assertBodyParserSafe, defineConfig } from '@kevinjohn/adonisjs-upload-guard'
import bodyParserConfig from '#config/bodyparser'

// Fail fast if global multipart auto-processing is ever turned on before authentication.
assertBodyParserSafe(bodyParserConfig)

/** Guarded post-auth multipart upload configuration for binary spreadsheet imports. */
export default defineConfig({
  tempDir: app.tmpPath('uploads'),
  maxConcurrentUploads: 4,
})
