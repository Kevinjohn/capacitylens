import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('generate-story-tables.mjs', import.meta.url));
const block = `<!-- generated:story-tables by \`pnpm run docs:stories\`; do not edit -->
<!-- /generated:story-tables -->`;
const readme = `# Stories

Hand-written introduction.

${block}
`;
const coverage = `# Matrix

**New** marks the stories first documented in this refresh: US-OFF-01.

${block}
`;
const story = (heading, status, access) => `# ${heading}

As an Editor, I want this so that it is recorded.

**Status:** ${status}
**Access:** ${access}
**Entry:** Anywhere.

## Acceptance criteria

**Status:** text below the header is not read.
`;

/** Create a story directory with two areas and return helpers that edit it and run the script. */
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'story-tables-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, text) => writeFileSync(join(root, path), text);
  mkdirSync(join(root, 'account'));
  mkdirSync(join(root, 'time-off'));
  write('README.md', readme);
  write('COVERAGE.md', coverage);
  write('account/US-ACC-01-name.md', story('US-ACC-01 — Edit my name', 'Current', 'Anyone.'));
  write(
    'time-off/US-OFF-01-add.md',
    story(
      'US-OFF-01 — Add time off',
      'Hidden — the form has no entry point.',
      'Editor | Admin, see\n[my name](../account/US-ACC-01-name.md).',
    ),
  );
  return {
    write,
    read: (path) => readFileSync(join(root, path), 'utf8'),
    run: (...args) => spawnSync(process.execPath, [script, ...args, root], { encoding: 'utf8' }),
  };
}

test('writes both indexes between the markers and changes nothing on a second run', (t) => {
  const { read, run } = fixture(t);
  assert.equal(run().status, 0);
  const first = [read('README.md'), read('COVERAGE.md')];

  assert.match(first[0], /\n2 stories across 2 areas\.\n/);
  assert.match(first[0], /\nHand-written introduction\.\n/);
  assert.match(
    first[0],
    /## Account\n\n\| Story .*\n\| -+ .*\n\| \[US-ACC-01\]\(account\/US-ACC-01-name\.md\) \| Edit my name \| Current \|\n/,
  );
  assert.match(
    first[0],
    /## Time Off\n[^#]*\| \[US-OFF-01\]\(time-off\/US-OFF-01-add\.md\) \| Add time off \| Hidden +\|\n/,
  );
  // The access link is rebased from the area folder, and a pipe cannot split the cell.
  assert.match(
    first[1],
    /\| Editor \\\| Admin, see \[my name\]\(account\/US-ACC-01-name\.md\)\. \| Hidden +\| New +\|\n/,
  );
  assert.match(first[1], /\| Edit my name \| Anyone\. +\| Current \| Existing +\|\n/);

  assert.equal(run('--check').status, 0);
  assert.equal(run().status, 0);
  assert.deepEqual([read('README.md'), read('COVERAGE.md')], first);
});

test('the check names each stale file and the command after a title changes', (t) => {
  const { read, write, run } = fixture(t);
  run();
  const before = read('README.md');
  write('account/US-ACC-01-name.md', story('US-ACC-01 — Change my name', 'Current', 'Anyone.'));

  const result = run('--check');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /README\.md is out of date/);
  assert.match(result.stderr, /COVERAGE\.md is out of date/);
  assert.match(result.stderr, /Run `pnpm run docs:stories`/);
  assert.equal(read('README.md'), before);
});

for (const [name, text, message] of [
  [
    'status',
    story('US-ACC-01 — Edit my name', '', 'Anyone.'),
    /missing the required "\*\*Status:\*\*"/,
  ],
  [
    'access',
    story('US-ACC-01 — Edit my name', 'Current', ''),
    /missing the required "\*\*Access:\*\*"/,
  ],
  [
    'status above its first section',
    story('US-ACC-01 — Edit my name', 'Current', 'Anyone.').replace('**Status:** Current\n', ''),
    /missing the required "\*\*Status:\*\*"/,
  ],
  [
    'heading with its own ID',
    story('US-ACC-02 — Edit my name', 'Current', 'Anyone.'),
    /the first heading must be "# US-ACC-01 — /,
  ],
  ['title', story('US-ACC-01', 'Current', 'Anyone.'), /the first heading must be "# US-ACC-01 — /],
  [
    'known status',
    story('US-ACC-01 — Edit my name', 'Live', 'Anyone.'),
    /status "Live" is not one of/,
  ],
])
  test(`names the story that has no ${name}`, (t) => {
    const { read, write, run } = fixture(t);
    write('account/US-ACC-01-name.md', text);

    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /account\/US-ACC-01-name\.md: /);
    assert.match(result.stderr, message);
    assert.equal(read('README.md'), readme);
  });

test('refuses a **New** entry that matches no story', (t) => {
  const { write, run } = fixture(t);
  write('COVERAGE.md', coverage.replace('US-OFF-01', 'US-OFF-09'));

  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /COVERAGE\.md: the "\*\*New\*\*" sentence lists unknown US-OFF-09/);
});

test('refuses a second story with an ID that is already used', (t) => {
  const { read, write, run } = fixture(t);
  write('time-off/US-ACC-01-copy.md', story('US-ACC-01 — Another action', 'Current', 'Anyone.'));

  const result = run();
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /time-off\/US-ACC-01-copy\.md: US-ACC-01 is already used by account\/US-ACC-01-name\.md/,
  );
  assert.equal(read('README.md'), readme);
});

test('refuses a story outside the area folders', (t) => {
  const { write, run } = fixture(t);
  write('US-ACC-02-lost.md', story('US-ACC-02 — Lost action', 'Current', 'Anyone.'));

  const result = run('--check');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /US-ACC-02-lost\.md: move the story into an area folder/);
});

for (const [name, file, text, message] of [
  ['markers', 'README.md', '# Stories\n', /README\.md: missing the .* markers/],
  [
    '**New** sentence',
    'COVERAGE.md',
    coverage.replace('**New** marks', 'These are'),
    /COVERAGE\.md: missing the "\*\*New\*\* marks/,
  ],
])
  test(`names the index file that has no ${name}`, (t) => {
    const { write, run } = fixture(t);
    write(file, text);

    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  });
