// Write the index tables in specs/user-stories/README.md and COVERAGE.md from the stories:
//
//   pnpm run docs:stories          rewrite the generated blocks
//   pnpm run docs:stories:check    fail when a block is out of date
//
// Only the text between the `generated:story-tables` marker comments is replaced. Both commands accept another
// story directory as an argument.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const command = 'pnpm run docs:stories';
const statuses = ['Current', 'Hidden', 'Removed', 'Demo', 'Operator', 'Planned'];

/** Read a `**Name:** value` line above the story's first section, joining a wrapped value. */
function readField(header, name, file) {
  const value = header
    .match(new RegExp(`^\\*\\*${name}:\\*\\*(.*(?:\\n(?!\\*\\*[\\w ]+:\\*\\*).+)*)`, 'm'))?.[1]
    .replaceAll('\n', ' ')
    .trim();
  if (!value) throw new Error(`${file}: missing the required "**${name}:**" field.`);
  return value;
}

/** Read the catalogue facts of one story; `path` is relative to the story directory. */
function readStory(directory, path) {
  const file = join(directory, path);
  const [header] = readFileSync(file, 'utf8').split(/^## /m);
  const id = basename(path).match(/^US-[A-Z]+-\d+/)?.[0];
  const title = header.match(/^# (US-[A-Z]+-\d+) — (.+)$/m);
  if (!id || title?.[1] !== id)
    throw new Error(`${file}: the first heading must be "# ${id ?? 'US-XXX-NN'} — Action title".`);
  const status = readField(header, 'Status', file).split(' — ')[0];
  if (!statuses.includes(status))
    throw new Error(`${file}: status "${status}" is not one of ${statuses.join(', ')}.`);
  // Links in a story are relative to its area folder; the tables sit one level up.
  const access = readField(header, 'Access', file).replace(
    /\]\((?![a-z]+:|#)([^)]+)\)/g,
    (_, target) => `](${posix.join(dirname(path), target)})`,
  );
  return { id, path, title: title[2], status, access };
}

function readAreas(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  const misplaced = entries.find(({ name }) => /^US-.*\.md$/.test(name));
  if (misplaced)
    throw new Error(`${join(directory, misplaced.name)}: move the story into an area folder.`);
  const areas = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((area) => ({
      name: area
        .split('-')
        .map((word) => word[0].toUpperCase() + word.slice(1))
        .join(' '),
      stories: readdirSync(join(directory, area))
        .filter((name) => name.endsWith('.md'))
        .sort()
        .map((name) => readStory(directory, `${area}/${name}`)),
    }));
  const pathById = new Map();
  for (const { id, path } of areas.flatMap(({ stories }) => stories)) {
    if (pathById.has(id))
      throw new Error(`${join(directory, path)}: ${id} is already used by ${pathById.get(id)}.`);
    pathById.set(id, path);
  }
  return areas;
}

/** No story records that it is newly documented; the coverage matrix's own introduction lists them. */
function readNewStories(text, areas, file) {
  const sentence = text.match(/\*\*New\*\* marks [^.]*\./)?.[0];
  if (!sentence) throw new Error(`${file}: missing the "**New** marks ..." sentence.`);
  const listed = sentence.match(/US-[A-Z]+-\d+/g) ?? [];
  const known = new Set(areas.flatMap(({ stories }) => stories.map(({ id }) => id)));
  const unknown = listed.filter((id) => !known.has(id));
  if (unknown.length)
    throw new Error(`${file}: the "**New**" sentence lists unknown ${unknown.join(', ')}.`);
  return new Set(listed);
}

function renderTables(areas, columns) {
  const row = (cells) => `| ${cells.map((cell) => cell.replaceAll('|', '\\|')).join(' | ')} |`;
  return areas
    .map(({ name, stories }) =>
      [
        `## ${name}\n`,
        row(columns.map(([heading]) => heading)),
        row(columns.map(() => '---')),
        ...stories.map((story) => row(columns.map(([, cell]) => cell(story)))),
      ].join('\n'),
    )
    .join('\n\n');
}

async function replaceBlock(text, content, file) {
  const start = `<!-- generated:story-tables by \`${command}\`; do not edit -->`;
  const end = '<!-- /generated:story-tables -->';
  const from = text.indexOf(start);
  const to = text.indexOf(end);
  if (from < 0 || to < from) throw new Error(`${file}: missing the ${start} ... ${end} markers.`);
  const options = await resolveConfig(join(repositoryRoot, 'README.md'));
  const block = await format(content, { ...options, parser: 'markdown' });
  return `${text.slice(0, from + start.length)}\n\n${block}\n${text.slice(to)}`;
}

/** Render both index files from the stories, as `{ file, current, expected }`. */
async function renderIndexes(directory) {
  const areas = readAreas(directory);
  const count = areas.reduce((total, { stories }) => total + stories.length, 0);
  const story = ['Story', ({ id, path }) => `[${id}](${path})`];
  const action = ['Action', ({ title }) => title];
  const access = ['Access', (entry) => entry.access];
  const status = ['Status', (entry) => entry.status];

  const readme = join(directory, 'README.md');
  const readmeText = readFileSync(readme, 'utf8');
  const coverage = join(directory, 'COVERAGE.md');
  const coverageText = readFileSync(coverage, 'utf8');
  const newStories = readNewStories(coverageText, areas, coverage);
  const catalogue = ['Catalogue', ({ id }) => (newStories.has(id) ? 'New' : 'Existing')];

  return [
    {
      file: readme,
      current: readmeText,
      expected: await replaceBlock(
        readmeText,
        `${count} stories across ${areas.length} areas.\n\n${renderTables(areas, [story, action, status])}`,
        readme,
      ),
    },
    {
      file: coverage,
      current: coverageText,
      expected: await replaceBlock(
        coverageText,
        renderTables(areas, [story, action, access, status, catalogue]),
        coverage,
      ),
    },
  ];
}

try {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const directory = args.find((arg) => arg !== '--check') ?? 'specs/user-stories';
  const indexes = await renderIndexes(resolve(repositoryRoot, directory));
  const stale = indexes.filter(({ current, expected }) => current !== expected);
  if (check && stale.length) {
    for (const { file } of stale) console.error(`${file} is out of date with the user stories.`);
    console.error(`Run \`${command}\` and commit the result.`);
    process.exitCode = 1;
  } else {
    if (!check) for (const { file, expected } of stale) writeFileSync(file, expected);
    console.log(
      stale.length
        ? `Updated ${stale.map(({ file }) => basename(file)).join(' and ')}.`
        : 'The user-story index tables are up to date.',
    );
  }
} catch (error) {
  // Every failure here names the file to fix, so the message is enough without a stack.
  console.error(`User-story tables: ${error.message}`);
  process.exitCode = 1;
}
