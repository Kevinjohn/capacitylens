import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { prefixLcovContent } from './prefix-lcov.mjs'

describe('prefixLcovContent', () => {
  it('prefixes relative SF records with the workspace path', () => {
    const input = [
      'TN:',
      'SF:src/lib/dateMath.ts',
      'DA:1,1',
      'end_of_record',
      'SF:./src/domain/access.ts',
      'DA:1,2',
      'end_of_record',
    ].join('\n')

    const output = prefixLcovContent(input, 'packages/shared')
    assert.equal(
      output,
      [
        'TN:',
        'SF:packages/shared/src/lib/dateMath.ts',
        'DA:1,1',
        'end_of_record',
        'SF:packages/shared/src/domain/access.ts',
        'DA:1,2',
        'end_of_record',
      ].join('\n')
    )
  })

  it('is idempotent when SF records already carry the prefix or an absolute path', () => {
    const input = [
      'SF:apps/frontend/src/App.tsx',
      'end_of_record',
      'SF:/abs/path/file.ts',
      'end_of_record',
    ].join('\n')

    assert.equal(prefixLcovContent(input, 'apps/frontend/'), input)
  })
})
