// Turn the Astro build in docs/ (built from the specs/docs/ sources) into standalone
// pages that open straight from disk (file://), with no web server.
//
// Astro renders every page's full content into its HTML and inlines most scripts, so the
// only things standing between the build and a double-clickable site are:
//   1. absolute URLs rooted at the deploy base (/capacitylens/...), which the
//      browser resolves against the filesystem root under file://
//   2. scripts that Astro links as separate module files
// The same output still works when served over HTTP (GitHub Pages), because relative
// links resolve the same way there.
//

import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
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

const files = walk(siteDir);

// A link to a folder opens a file listing from disk, so only files count as pages.
const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

// Map an absolute base-rooted URL to one relative to the page's directory.
// A trailing slash means the directory's index page.
const toRelative = (pageDir, absolutePath) => {
  let target = absolutePath.slice(BASE.length);
  if (target === '' || target.endsWith('/')) target += 'index.html';
  // Starlight links a section page as admin.html, but it is published as admin/index.html.
  if (!existsSync(join(siteDir, target))) target = target.replace(/\.html$/, '/index.html');
  const rel = relative(pageDir, join(siteDir, target));
  return rel === '' ? 'index.html' : rel;
};

let pages = 0;
for (const file of files.filter((f) => f.endsWith('.html'))) {
  const pageDir = dirname(file);
  const html = readFileSync(file, 'utf8')
    // Browsers refuse to load module files under file://, so self-contained scripts go inline.
    // Search and the "On this page" outline import other modules, so they work only when served.
    // A script containing a closing tag would end early if inlined; left linked, it fails docs:test.
    .replace(new RegExp(`<script type="module" src="${BASE}([^"]+)"></script>`, 'g'), (tag, script) => {
      const source = readFileSync(join(siteDir, script), 'utf8').trim();
      return /\bimport\b|<\/script/i.test(source) ? tag : `<script type="module">${source}</script>`;
    })
    .replace(new RegExp(`(href|src)="(${BASE}[^"]*|${BASE.slice(0, -1)})"`, 'g'), (attribute, name, url) => {
      // The 404 page is served at any depth, so its links have to stay absolute.
      if (relative(siteDir, file) === '404.html') return attribute;
      const [path, hash] = (url === BASE.slice(0, -1) ? BASE : url).split('#');
      return `${name}="${toRelative(pageDir, path)}${hash ? '#' + hash : ''}"`;
    })
    // Wide tables scroll sideways, so the keyboard has to reach them.
    .replaceAll('<table>', '<table tabindex="0">')
    // Strip trailing whitespace so a rebuild is byte-for-byte stable.
    .replace(/[^\S\r\n]+$/gm, '');

  writeFileSync(file, html);
  pages++;
}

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
const leftovers = walk(siteDir)
  .filter((f) => f.endsWith('.html') || f.endsWith('.css'))
  .filter((f) => relative(siteDir, f) !== '404.html' && leftoverPattern.test(readFileSync(f, 'utf8')))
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
    // Only the hosted 404 page still has base-rooted URLs, which the check above guarantees.
    const resolved = target.startsWith(BASE)
      ? join(siteDir, target.slice(BASE.length) || 'index.html')
      : resolve(dirname(file), target);
    if (target.startsWith('/') !== target.startsWith(BASE) || !isFile(resolved)) {
      broken.push(`${relative(siteDir, file)} → ${target}`);
    }
  }
}
// A section link must name an id on its page, or the reader lands at the top.
const idsByPage = new Map();
const idsOf = (page) => {
  if (!idsByPage.has(page))
    idsByPage.set(
      page,
      new Set([...readFileSync(page, 'utf8').matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id)),
    );
  return idsByPage.get(page);
};
for (const file of files.filter((f) => f.endsWith('.html') && relative(siteDir, f) !== '404.html')) {
  for (const [, path, section] of readFileSync(file, 'utf8').matchAll(/href="([^"#:]*)#([^"]+)"/g)) {
    const page = path ? resolve(dirname(file), path) : file;
    if (isFile(page) && !idsOf(page).has(decodeURIComponent(section)))
      broken.push(`${relative(siteDir, file)} → ${path}#${section}`);
  }
}
if (broken.length > 0) {
  console.error(`docs-standalone: links with no file or section at the other end:\n  ${broken.join('\n  ')}`);
  process.exit(1);
}

console.log(`docs-standalone: rewrote ${pages} pages for file:// and relative serving.`);
