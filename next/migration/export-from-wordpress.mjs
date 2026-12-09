// One-time export: WordPress's page and menu data -> content files in the repo.
//
//   node migration/export-from-wordpress.mjs
//
// Reads the snapshot in migration/wordpress/ (taken from the live site's
// /wp-json/wp/v2/pages and /wp-json/wp-api-menus/v2/menus/2) and writes
// content/pages/<slug>.md, content/menu.yml, and a transitional lookup of the
// resized images WordPress generated, used until the photos move to R2.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pages = JSON.parse(fs.readFileSync(path.join(here, 'wordpress/pages.json'), 'utf8'));
const menu = JSON.parse(fs.readFileSync(path.join(here, 'wordpress/menu.json'), 'utf8'));

const UPLOADS = /^https?:\/\/(www\.)?krescentcarasso\.com\/wp-content\/uploads\//;
const LITERAL = new Set(['about', 'clients', 'contact', 'eat-drink', 'spaces']);
// Unreachable on the live site today: no route serves them.
const SKIP = new Set(['explore', 'home-old', 'travel']);
const MAX_ROW_HEIGHT = 520;
const MAX_PER_ROW = 4;

const sizes = {};

function rel(url) {
  const r = String(url).replace(UPLOADS, '');
  if (r === url) throw new Error(`unexpected image url: ${url}`);
  return r;
}

function image(i) {
  if (!i || !i.url) return undefined;
  const src = rel(i.url);
  sizes[src] = {
    large: i.sizes?.large ? rel(i.sizes.large) : src,
    medium_large: i.sizes?.medium_large ? rel(i.sizes.medium_large) : src,
  };
  const out = { src, width: i.width, height: i.height };
  if (i.alt && i.alt.trim()) out.alt = i.alt.trim();
  return out;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(s) {
  return String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) =>
    e[0] === '#'
      ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
      : ENTITIES[e.toLowerCase()] ?? m);
}

function chunk(list, n) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

// The old computeRowImageCount(): smallest N whose tallest row fits 520px.
function chooseN(images, width) {
  const padding = width > 768 ? 6 : 0;
  for (let n = 1; n <= MAX_PER_ROW; n++) {
    const rows = chunk(images, n);
    const first = rows[0].length;
    const tallest = Math.max(...rows.map(r => {
      const ratios = r.reduce((s, i) => s + i.width / i.height, 0);
      const h = (width - (r.length - 1) * padding) / ratios;
      return padding + (r.length === first ? h : Math.min(h, MAX_ROW_HEIGHT));
    }));
    if (tallest <= MAX_ROW_HEIGHT) return n;
  }
  return MAX_PER_ROW;
}

const written = [];
for (const p of pages) {
  if (SKIP.has(p.slug)) continue;
  const acf = p.acf || {};
  const raw = (p.content?.rendered ?? '').replace(/http:\/\//g, 'https://');
  const contactForm = raw.includes('wpcf7');
  // The Contact Form 7 markup is replaced by the site's own form component.
  const body = raw.replace(/<div[^>]*class="wpcf7"[\s\S]*/i, '').trim();

  const fm = {
    title: decode(p.title?.rendered ?? p.slug),
    kind: p.slug === 'home' ? 'home' : LITERAL.has(p.slug) ? 'page' : 'project',
  };
  const hero = image(acf.hero_image);
  const grid = image(acf.grid_image);
  if (hero) fm.hero = hero;
  if (grid) fm.grid_image = grid;
  if (contactForm) fm.contact_form = true;

  const gallery = (acf.gallery || []).map(image).filter(Boolean);
  if (gallery.length) {
    // Her rows, written out: the old layout grouped the gallery in fours.
    fm.gallery = chunk(gallery, MAX_PER_ROW);
    if (chooseN(gallery, 1024) === 2 && chooseN(gallery, 1440) === MAX_PER_ROW) fm.pairs = true;
  }
  const collection = (acf.collection || [])
    .map(l => (l.image ? [image(l.image)] : l.image_one ? [image(l.image_one), image(l.image_two)] : []))
    .map(r => r.filter(Boolean))
    .filter(r => r.length);
  if (collection.length) fm.collection = collection;

  const file = path.join(root, 'content/pages', `${p.slug}.md`);
  fs.writeFileSync(file, `---\n${stringify(fm, { lineWidth: 0 })}---\n${body}\n`);
  written.push(p.slug);
}

const menuOut = (menu.items || []).map(item => {
  const out = { title: decode(item.title), path: `/${item.object_slug}` };
  if (item.children?.length) {
    out.children = item.children.map(c => ({ title: decode(c.title), page: c.object_slug }));
  }
  return out;
});
fs.writeFileSync(path.join(root, 'content/menu.yml'), stringify(menuOut, { lineWidth: 0 }));
fs.writeFileSync(path.join(here, 'wordpress-image-sizes.json'), JSON.stringify(sizes, null, 1) + '\n');

console.log(`pages written: ${written.length} (${written.join(', ')})`);
console.log(`skipped: ${[...SKIP].join(', ')}`);
console.log(`menu items: ${menuOut.length}`);
console.log(`distinct images: ${Object.keys(sizes).length}`);
