import assert from 'node:assert/strict'
import test from 'node:test'
import { readCommit, selectValidation } from './select-validation.mjs'

const main = 'a'.repeat(40)
const branch = 'b'.repeat(40)
const tree = 'c'.repeat(40)
const runUrl = 'https://github.com/Kevinjohn/capacitylens/actions/runs/1'
const merged = { parents: [main, branch], tree, mergedTree: tree, validatedRunUrl: runUrl }

test('a merge whose tree a manual run already passed skips validation', () => {
  assert.deepEqual(selectValidation(merged), {
    scope: 'skip',
    reason: `the identical tree passed ${runUrl}`,
  })
})

test('a commit that is not a two-parent merge runs validation', () => {
  for (const parents of [[], [main], [main, branch, 'd'.repeat(40)]])
    assert.equal(selectValidation({ ...merged, parents }).scope, 'run', `${parents.length}`)
})

test('a merge into a main that had moved runs validation', () => {
  assert.equal(selectValidation({ ...merged, mergedTree: 'e'.repeat(40) }).scope, 'run')
})

test('a merge with no successful manual run on the branch head runs validation', () => {
  assert.equal(selectValidation({ ...merged, validatedRunUrl: '' }).scope, 'run')
})

test('two trees that could not be read never count as equal', () => {
  assert.equal(selectValidation({ ...merged, tree: '', mergedTree: '' }).scope, 'run')
})

test('the commit is read from git and the manual runs on the merged branch head', () => {
  const calls = []
  const read = (command, args) => {
    calls.push([command, ...args].join(' '))
    if (args[0] === 'rev-list') return `${'f'.repeat(40)} ${main} ${branch}`
    if (args[0] === 'rev-parse') return tree
    return runUrl
  }
  assert.deepEqual(readCommit(read, 'Kevinjohn/capacitylens'), merged)
  assert.ok(calls.includes(`git rev-parse ${branch}^{tree}`))
  const lookup = calls.find((call) => call.startsWith('gh api'))
  assert.match(
    lookup,
    /repos\/Kevinjohn\/capacitylens\/actions\/workflows\/validation\.yml\/runs\?/
  )
  assert.match(lookup, new RegExp(`head_sha=${branch}&event=workflow_dispatch&status=success`))
})

test('a failed read selects validation instead of failing the selection', () => {
  const failing = (command, args) => {
    if (command === 'gh') throw new Error('rate limited')
    if (args[0] === 'rev-list') return `${'f'.repeat(40)} ${main} ${branch}`
    return tree
  }
  assert.equal(selectValidation(readCommit(failing, 'Kevinjohn/capacitylens')).scope, 'run')
  const noGit = () => {
    throw new Error('not a repository')
  }
  assert.equal(selectValidation(readCommit(noGit, 'Kevinjohn/capacitylens')).scope, 'run')
})
