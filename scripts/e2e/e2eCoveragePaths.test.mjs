import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  extractBuiltAssetPath,
  isE2eCoverageEnabled,
  isIncludedFrontendSource,
  normalizeFrontendSourcePath,
} from './e2eCoveragePaths.mjs'

describe('isE2eCoverageEnabled', () => {
  it('enables coverage only when CAPACITYLENS_E2E_COVERAGE is 1', () => {
    assert.equal(isE2eCoverageEnabled({}), false)
    assert.equal(isE2eCoverageEnabled({ CAPACITYLENS_E2E_COVERAGE: '0' }), false)
    assert.equal(isE2eCoverageEnabled({ CAPACITYLENS_E2E_COVERAGE: 'true' }), false)
    assert.equal(isE2eCoverageEnabled({ CAPACITYLENS_E2E_COVERAGE: '1' }), true)
  })
})

describe('extractBuiltAssetPath', () => {
  it('extracts built SPA asset paths and ignores non-asset scripts', () => {
    assert.equal(
      extractBuiltAssetPath('http://127.0.0.1:4173/assets/index-Abc123.js'),
      'assets/index-Abc123.js'
    )
    assert.equal(
      extractBuiltAssetPath('http://127.0.0.1:4173/assets/rolldown-runtime-CO0Nlsmt.js'),
      null
    )
    assert.equal(extractBuiltAssetPath('http://127.0.0.1:4173/assets/styles.css'), null)
    assert.equal(extractBuiltAssetPath('http://127.0.0.1:4173/assets/../secret.js'), null)
    assert.equal(extractBuiltAssetPath('about:blank'), null)
    assert.equal(extractBuiltAssetPath(''), null)
  })
})

describe('normalizeFrontendSourcePath and isIncludedFrontendSource', () => {
  it('normalizes Vite sourcemap paths into repo-root-relative frontend paths', () => {
    assert.equal(
      normalizeFrontendSourcePath('../../apps/frontend/src/hooks/useDragResize.ts'),
      'apps/frontend/src/hooks/useDragResize.ts'
    )
    assert.equal(
      normalizeFrontendSourcePath('apps/frontend/src/components/scheduler/AllocationBar.tsx'),
      'apps/frontend/src/components/scheduler/AllocationBar.tsx'
    )
  })

  it('includes authored frontend files and excludes generated, test and compiled shared files', () => {
    assert.equal(isIncludedFrontendSource('../../apps/frontend/src/hooks/useDragResize.ts'), true)
    assert.equal(
      isIncludedFrontendSource('../../apps/frontend/src/components/projects/ProjectForm.tsx'),
      true
    )
    assert.equal(
      isIncludedFrontendSource('../../apps/frontend/src/paraglide/messages/en.js'),
      false
    )
    assert.equal(isIncludedFrontendSource('../../apps/frontend/src/main.tsx'), false)
    assert.equal(isIncludedFrontendSource('../../apps/frontend/src/router.tsx'), false)
    assert.equal(isIncludedFrontendSource('../../apps/frontend/src/vite-env.d.ts'), false)
    assert.equal(isIncludedFrontendSource('../../apps/frontend/src/test/setup.ts'), false)
    assert.equal(isIncludedFrontendSource('../../apps/frontend/src/lib/dateUtils.test.ts'), false)
    assert.equal(
      isIncludedFrontendSource('../../apps/frontend/src/api/contracts.typecheck.ts'),
      false
    )
    assert.equal(isIncludedFrontendSource('../../packages/shared/dist/domain/access.js'), false)
    assert.equal(isIncludedFrontendSource('../../node_modules/react/index.js'), false)
  })
})
