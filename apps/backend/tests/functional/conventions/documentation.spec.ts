import { test } from '@japa/runner'
import { existsSync, readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import {
  listDocumentationLinkFailures,
  listReadmeLinkFailures,
  listStoryLinkFailures,
  listStoryFiles,
  listStoryPaths,
  readRepositoryFile,
  repositoryRoot,
} from '#tests/helpers/documentation'

test.group('documentation and repository rule contracts', () => {
  test('keeps the README install commands and success check in step with the guide', ({
    assert,
  }) => {
    const installBlock = (text: string) => /```bash\n(sudo git clone[\s\S]*?)```/.exec(text)?.[1]
    const guide = readRepositoryFile('docs-src/self-hosting/install-without-docker.md')
    const readme = readRepositoryFile('README.md')
    assert.isString(installBlock(readme))
    assert.equal(installBlock(readme), installBlock(guide))
    for (const text of [readme, guide]) assert.include(text, '`"isHealthy":true`')
  })

  test('keeps local Markdown links from the public README resolvable', ({ assert }) => {
    assert.deepEqual(listReadmeLinkFailures(readRepositoryFile('README.md')), [])
  })

  test('keeps user-story source and documentation references resolvable', ({ assert }) => {
    const sourceReferences =
      /`((?:apps\/backend|apps\/frontend|packages\/shared|e2e)\/[^`]+\.[cm]?[jt]sx?)`/g
    const files = listStoryFiles()
    const catalogue = readRepositoryFile('user-stories/README.md')
    const indexed = [...catalogue.matchAll(/\]\(([^)]+\/US-[^)]+\.md)\)/g)].map((match) => match[1])
    assert.equal(Number(catalogue.match(/\n(\d+) stories across/)?.[1]), files.length)
    assert.equal(indexed.length, files.length)
    assert.equal(new Set(indexed).size, files.length)
    assert.deepEqual(indexed.toSorted(), listStoryPaths())

    const matrix = readRepositoryFile('user-stories/COVERAGE.md')
    const matrixPaths = [...matrix.matchAll(/\]\(([^)]+\/US-[^)]+\.md)\)/g)].map(
      (match) => match[1]
    )
    assert.deepEqual(
      matrixPaths.toSorted(),
      listStoryPaths(),
      'Every story appears once in the matrix'
    )
    const identifiers = new Set<string>()

    for (const file of files) {
      const content = readFileSync(file, 'utf8')
      const identifier = content.match(/^# (US-[A-Z]+-\d+) — /)?.[1]
      assert.isDefined(identifier, `Missing story identifier: ${file}`)
      assert.isFalse(identifiers.has(identifier!), `Duplicate story identifier: ${identifier}`)
      identifiers.add(identifier!)
      assert.match(content.replace(/\s+/g, ' '), /As an? .+, I want .+ so that .+/)
      assert.match(content, /^\*\*Status:\*\* (?:Current|Hidden|Removed|Demo|Operator|Planned)\b/m)
      const pathInCatalogue = relative(resolve(repositoryRoot, 'user-stories'), file)
      const matrixRow = matrix.split('\n').find((line) => line.includes(`](${pathInCatalogue})`))
      const matrixStatus = matrixRow?.match(
        /\|\s*(Current|Hidden|Removed|Demo|Operator|Planned)\s*\|\s*(?:New|Existing)\s*\|$/
      )?.[1]
      const storyStatus = content.match(/^\*\*Status:\*\* (\w+)/m)?.[1]
      assert.equal(matrixStatus, storyStatus, `Matrix status differs for ${pathInCatalogue}`)
      assert.match(content, /^\*\*Access:\*\* \S/m)
      assert.match(content, /^\*\*Entry:\*\* \S/m)
      assert.match(content, /^\*\*Documentation:\*\* \[/m)
      assert.match(content, /^\*\*Source:\*\* \[/m)
      assert.match(content, /^## Acceptance criteria$/m)
      assert.match(content, /^(?:- \S|\|\s+Field\s+\|)/m)
      const metadata = content.split(/^## Acceptance criteria$/m, 1)[0] ?? ''
      assert.deepEqual(listStoryLinkFailures(file, content), [], file)
      for (const [, path] of metadata.matchAll(sourceReferences)) {
        if (path) assert.isTrue(existsSync(resolve(repositoryRoot, path)), `Missing source ${path}`)
      }
      assert.deepEqual(listDocumentationLinkFailures(file, metadata), [], file)
    }
  })

  test('keeps a user flow and a source-linked code flow on every story', ({ assert }) => {
    for (const file of listStoryFiles()) {
      const content = readFileSync(file, 'utf8')
      assert.lengthOf([...content.matchAll(/^## User flow$/gm)], 1, file)
      assert.lengthOf([...content.matchAll(/^## Code flow$/gm)], 1, file)
      const userStart = content.indexOf('## User flow')
      const codeStart = content.indexOf('## Code flow')
      assert.isBelow(userStart, codeStart, `User flow must precede code flow: ${file}`)
      const userFlow = content.slice(userStart, codeStart)
      assert.match(userFlow, /^```mermaid\n[\s\S]+?^```$/m, `Missing user flowchart: ${file}`)
      const diagrams = [...content.matchAll(/^```mermaid\n([\s\S]+?)^```$/gm)]
      assert.lengthOf(diagrams, 2, `Expected user and code diagrams: ${file}`)
      for (const diagram of diagrams) assert.match(diagram[1]!, /^flowchart (?:TD|LR)\b/, file)
      assert.match(content.slice(codeStart), /^\*\*Code references:\*\*\s+(?:- )?\[/m, file)
    }
  })
})
