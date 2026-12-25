// Turn the Astro build in docs/ (built from the specs/docs/ sources) into standalone
// pages that open straight from disk (file://), with no web server and no JavaScript
// apart from small inline enhancements tagged with data-cl-keep.
//
// Astro renders every page's full content into its HTML, so the only things standing
// between the build and a double-clickable site are:
//   1. absolute URLs rooted at the deploy base (/capacitylens/...), which the
//      browser resolves against the filesystem root under file://
//   2. section index pages, which Astro writes as admin.html rather than the
//      published admin/index.html
//   3. Starlight's enhancement scripts, which are modules and cannot load under file://
// The same output still works when served over HTTP (GitHub Pages), because relative
// links resolve the same way there.
//

import {
  existsSync,
  globSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, SITE_URL } from '../../specs/docs/src/site.ts';

const repoDir = join(dirname(fileURLToPath(import.meta.url)), '../..');
const siteDir = join(repoDir, 'docs');

if (!existsSync(join(siteDir, 'index.html'))) {
  console.error(
    `docs-standalone: no build found at ${siteDir} — run \`astro build --root specs/docs\` first.`,
  );
  process.exit(1);
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

// Publish each section's index page inside its folder, as its /admin/ address requires.
const sectionPages = new Map();
for (const source of globSync('**/index.md', { cwd: join(repoDir, 'specs/docs') })) {
  const section = dirname(source);
  if (section === '.' || !existsSync(join(siteDir, `${section}.html`))) continue;
  mkdirSync(join(siteDir, section), { recursive: true });
  renameSync(join(siteDir, `${section}.html`), join(siteDir, section, 'index.html'));
  sectionPages.set(`${section}.html`, `${section}/index.html`);
}

const files = walk(siteDir);

// Map an absolute base-rooted URL to one relative to the page's directory.
// A trailing slash means the directory's index page.
const toRelative = (pageDir, absolutePath) => {
  let target = absolutePath.slice(BASE.length);
  if (target === '' || target.endsWith('/')) target += 'index.html';
  target = sectionPages.get(target) ?? target;
  const rel = relative(pageDir, join(siteDir, target));
  return rel === '' ? 'index.html' : rel;
};

let pages = 0;
for (const file of files.filter((f) => f.endsWith('.html'))) {
  const pageDir = dirname(file);
  let html = readFileSync(file, 'utf8');
  // Starlight's scripts go except for small inline enhancements tagged with data-cl-keep. They need
  // no bundle or network request under file://, and one rewrites the hosted 404 home link for
  // file:// access. Repeat until stable so a removal cannot splice a new tag from its neighbours.
  for (let previous; previous !== html;) {
    previous = html;
    html = html.replace(/<script\b([^>]*)>[\s\S]*?<\/script\b[^>]*>/gi, (tag, attrs) =>
      attrs.includes('data-cl-keep') ? tag : '',
    );
  }

  html = html
    .replace(/(href|src)="(\/capacitylens\/[^"]*|\/capacitylens)"/g, (attribute, name, url) => {
      // The 404 page is served at any depth, so its home link has to stay absolute.
      if (relative(siteDir, file) === '404.html') return attribute;
      const [path, hash] = (url.endsWith('/capacitylens') ? url + '/' : url).split('#');
      return `${name}="${toRelative(pageDir, path)}${hash ? '#' + hash : ''}"`;
    })
    // Long code blocks and wide tables scroll sideways, so the keyboard has to reach them.
    .replaceAll('<pre data-language=', '<pre tabindex="0" data-language=')
    .replaceAll('<table>', '<table tabindex="0">')
    // Removing scripts can leave indentation on otherwise empty lines.
    // Normalise it here so a rebuild is byte-for-byte stable.
    .replace(/[^\S\r\n]+$/gm, '');

  writeFileSync(file, html);
  pages++;
}

// The scripts are no longer referenced by anything.
for (const file of files.filter((f) => f.endsWith('.js'))) rmSync(file);

// Astro splits its sitemap into an index and parts, and lists section pages at their unpublished
// addresses. The site keeps the single sitemap.xml that robots.txt names.
for (const file of files.filter((f) => /sitemap-[^/]+\.xml$/.test(f))) rmSync(file);
const locations = files
  .filter((f) => f.endsWith('.html'))
  .map((f) => relative(siteDir, f).replace(/(^|\/)index\.html$/, '$1'))
  .filter((path) => path !== '404.html')
  .sort()
  .map((path) => `<url><loc>${SITE_URL}${path}</loc></url>`);
writeFileSync(
  join(siteDir, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations.join('\n')}\n</urlset>\n`,
);

// Nothing should still point at the deploy base; a leftover means a URL shape
// this script does not know about, which would 404 under file://. Match only
// attribute values and CSS url(). Code blocks legitimately mention paths and
// external URLs that contain the word.
const leftoverPattern = new RegExp(`(href|src)="${BASE}|url\\(${BASE.replaceAll('/', '\\/')}`);
const hosted404HomeHref = `${BASE}index.html`;
const leftovers = walk(siteDir)
  .filter((f) => f.endsWith('.html') || f.endsWith('.css'))
  .filter((f) => {
    const html = readFileSync(f, 'utf8');
    // The generated 404 keeps this one base-rooted link for nested hosted routes.
    const checked =
      relative(siteDir, f) === '404.html' ? html.replace(`href="${hosted404HomeHref}"`, '') : html;
    return leftoverPattern.test(checked);
  })
  .map((f) => relative(siteDir, f));
if (leftovers.length > 0) {
  console.error(`docs-standalone: absolute ${BASE} URLs remain in: ${leftovers.join(', ')}`);
  process.exit(1);
}

// Every local link and asset reference must resolve to a file that exists, the
// way a browser opening the page from disk would resolve it. The absolute-URL
// check above only catches URLs still carrying the deploy base; this catches the
// other ways a shipped page can point at nothing, such as an extensionless href that
// needs a server to rewrite it, or a file the build never copied.
const localTargets = (html) => {
  const found = [];
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]*)"/g)) found.push(url);
  for (const [, url] of html.matchAll(/url\(["']?([^"')]+)["']?\)/g)) found.push(url);
  return found
    .map((url) => url.split('#')[0].split('?')[0])
    .filter((url) => url && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url))
    .map((url) => decodeURIComponent(url));
};

const broken = [];
for (const file of walk(siteDir).filter((f) => f.endsWith('.html') || f.endsWith('.css'))) {
  for (const target of localTargets(readFileSync(file, 'utf8'))) {
    // A root-relative URL has no meaning under file://. It points at the
    // filesystem root, except the 404 home link, which its file script rewrites.
    const hosted404Home = relative(siteDir, file) === '404.html' && target === hosted404HomeHref;
    const resolved = target.startsWith('/') ? null : resolve(dirname(file), target);
    if (!hosted404Home && (!resolved || !existsSync(resolved))) {
      broken.push(`${relative(siteDir, file)} → ${target}`);
    }
  }
}
if (broken.length > 0) {
  console.error(`docs-standalone: links with no file at the other end:\n  ${broken.join('\n  ')}`);
  process.exit(1);
}

console.log(`docs-standalone: rewrote ${pages} pages for file:// and relative serving.`);
