// Runs before every build: content/ -> the data the site reads, plus the sitemap
// and robots file. Content files are the source of truth; everything written
// here is generated and gitignored.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { imageSize } from 'image-size';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://krescentcarasso.com';

// The old site's photos, copied from WordPress to R2 along with the resized copies
// it made. Those have names we can't derive, so they come from a lookup recorded
// at export time. Photos added since have no resized copies.
const UPLOADS = 'https://images.krescentcarasso.com/uploads/';
const sizes = JSON.parse(fs.readFileSync(path.join(root, 'migration/wordpress-image-sizes.json'), 'utf8'));

// The gallery layout needs every photo's width and height. They're looked up
// here rather than typed into the content files, so replacing a photo in the
// CMS can never leave a stale size behind. A photo not seen before is measured
// once and remembered.
const dimensionsFile = path.join(root, 'scripts/image-dimensions.json');
const dimensions = JSON.parse(fs.readFileSync(dimensionsFile, 'utf8'));
const urlFor = src => (/^https?:\/\//.test(src) ? src : UPLOADS + src);
// Lookups are keyed by the path under WordPress's uploads folder, as exported.
const keyFor = src => (src.startsWith(UPLOADS) ? src.slice(UPLOADS.length) : src);

async function measure(src) {
  for (const range of ['bytes=0-262143', null]) {
    const res = await fetch(urlFor(src), range ? { headers: { Range: range } } : {});
    if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
    try {
      const { width, height } = imageSize(new Uint8Array(await res.arrayBuffer()));
      return [width, height];
    } catch (e) {
      if (!range) throw new Error(`${src}: can't read image size (${e.message})`);
    }
  }
}

function image(i) {
  if (!i?.src) return undefined;
  const key = keyFor(i.src);
  const s = sizes[key] ?? {};
  const [width, height] = dimensions[key];
  return {
    url: urlFor(i.src),
    large: urlFor(s.large ?? key),
    medium: urlFor(s.medium_large ?? key),
    width,
    height,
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

const dir = path.join(root, 'content/pages');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort()
  .map(name => ({ slug: name.replace(/\.md$/, ''), ...readPage(path.join(dir, name)) }));

const srcs = files.flatMap(({ fm }) =>
  [fm.hero, fm.grid_image, ...(fm.gallery ?? []).flat(), ...(fm.collection ?? []).flat()])
  .map(i => i?.src && keyFor(i.src)).filter(Boolean);
const unknown = [...new Set(srcs)].filter(src => !dimensions[src]);
for (const src of unknown) dimensions[src] = await measure(src);
if (unknown.length) {
  fs.writeFileSync(dimensionsFile, JSON.stringify(Object.fromEntries(Object.entries(dimensions).sort()), null, 0).replace(/\],"/g, '],\n"'));
  console.log(`measured ${unknown.length} new image(s)`);
}

const pages = {};
for (const { slug, fm, body } of files) {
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
  columns: item.columns,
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
  `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);

console.log(`content: ${Object.keys(pages).length} pages, ${menu.length} menu items, ${urls.length} sitemap urls`);
