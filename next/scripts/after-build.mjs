// Flatten prerendered pages from x/index.html to x.html.
//
// Cloudflare Pages serves a page at x/index.html by 308-redirecting /x to /x/.
// This site's URLs have no trailing slash: the canonicals, the sitemap, and
// the addresses search engines already index. Served as x.html, /x answers
// directly and /x/ redirects to it instead, so every URL matches its canonical.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist/next/browser');

function pages(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...pages(full));
    else if (entry.name === 'index.html' && dir !== out) found.push(full);
  }
  return found;
}

// Deepest first, so projects/arca/ is handled before projects/.
const files = pages(out).sort((a, b) => b.split(path.sep).length - a.split(path.sep).length);
for (const file of files) {
  const dir = path.dirname(file);
  fs.renameSync(file, `${dir}.html`);
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}
console.log(`flattened ${files.length} pages to name.html`);
