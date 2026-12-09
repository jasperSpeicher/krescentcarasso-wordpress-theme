// Runs before every build: content/ -> the data the site reads, plus the sitemap
// and robots file. Content files are the source of truth; everything written
// here is generated and gitignored.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://krescentcarasso.com';

// Photos are still served from WordPress until they move to R2. WordPress made
// its own resized copies with names we can't derive, so they come from a lookup
// recorded at export time.
const UPLOADS = 'https://krescentcarasso.com/wp-content/uploads/';
const sizes = JSON.parse(fs.readFileSync(path.join(root, 'migration/wordpress-image-sizes.json'), 'utf8'));

function image(i) {
  if (!i) return undefined;
  const s = sizes[i.src] ?? {};
  return {
    url: UPLOADS + i.src,
    large: UPLOADS + (s.large ?? i.src),
    medium: UPLOADS + (s.medium_large ?? i.src),
    width: i.width,
    height: i.height,
    alt: i.alt ?? '',
  };
}

function readPage(file) {
  const text = fs.readFileSync(file, 'utf8');
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error(`${file}: missing frontmatter`);
  return { fm: parse(match[1]), body: match[2].trim() };
}

function pathFor(slug, kind) {
  if (kind === 'home') return '/';
  if (kind === 'project') return `/projects/${slug}`;
  return `/${slug}`;
}

const pages = {};
const dir = path.join(root, 'content/pages');
for (const name of fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort()) {
  const slug = name.replace(/\.md$/, '');
  const { fm, body } = readPage(path.join(dir, name));
  pages[slug] = {
    slug,
    kind: fm.kind,
    path: pathFor(slug, fm.kind),
    title: fm.title,
    body,
    hero: image(fm.hero),
    grid_image: image(fm.grid_image),
    contact_form: !!fm.contact_form,
    pairs: !!fm.pairs,
    gallery: fm.gallery?.map(row => row.map(image)),
    collection: fm.collection?.map(row => row.map(image)),
  };
}

const menu = parse(fs.readFileSync(path.join(root, 'content/menu.yml'), 'utf8')).map(item => ({
  title: item.title,
  path: item.path,
  slug: item.path.replace(/^\//, ''),
  children: item.children?.map(c => ({
    title: c.title,
    path: pages[c.page]?.path ?? `/projects/${c.page}`,
    gridImage: pages[c.page]?.grid_image?.medium,
  })),
}));

fs.mkdirSync(path.join(root, 'src/generated'), { recursive: true });
fs.writeFileSync(path.join(root, 'src/generated/site.json'), JSON.stringify({ pages, menu }));

const urls = Object.values(pages).map(p => p.path).sort();
fs.writeFileSync(path.join(root, 'public/sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(u => `  <url><loc>${ORIGIN}${u}</loc></url>`).join('\n') +
  '\n</urlset>\n');
fs.writeFileSync(path.join(root, 'public/robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);

console.log(`content: ${Object.keys(pages).length} pages, ${menu.length} menu items, ${urls.length} sitemap urls`);
