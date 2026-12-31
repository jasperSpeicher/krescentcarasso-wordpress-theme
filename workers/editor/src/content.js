// Reading and changing the site's content files. Pure functions: no network.

import { parse, stringify } from 'yaml';

export class EditError extends Error {}

// The only files this server may ever write.
const WRITABLE = /^next\/content\/(pages\/[a-z0-9]+(-[a-z0-9]+)*\.md|menu\.yml)$/;
export const isWritable = path => WRITABLE.test(path);

export const MENU = 'next/content/menu.yml';
export const PAGES = 'next/content/pages';

export function pagePath(slug) {
  const path = `${PAGES}/${slug}.md`;
  if (!isWritable(path)) throw new EditError(`"${slug}" isn't a page name. Use list_pages to see them.`);
  return path;
}

export function urlPath(slug, kind) {
  if (kind === 'home') return '/';
  return kind === 'project' ? `/projects/${slug}` : `/${slug}`;
}

export function readPage(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new EditError('That page file is damaged. Ask Jasper to look at it.');
  return { fm: parse(m[1]), body: m[2] };
}

export const writePage = ({ fm, body }) => `---\n${stringify(fm, { lineWidth: 0 })}---\n${body}`;
export const readMenu = text => parse(text);
export const writeMenu = menu => stringify(menu, { lineWidth: 0 });

// ---- Text. Page bodies are HTML that the site renders unescaped, so text from
// the chat is always escaped here and never reaches a page as markup.

const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const unescape = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? all;
  const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

// Alternates text (even positions) with markup (odd), keeping <style> whole.
const split = html => html.split(/(<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]*>)/i);

export function plainText(body) {
  return unescape(split(body)
    .map((part, i) => (i % 2 ? (/^<(br|\/p|\/div|\/li|\/h\d)/i.test(part) ? '\n' : '') : part.replace(/\n/g, ' ')))
    .join(''))
    .split('\n').map(l => l.trim()).filter(Boolean).join('\n');
}

// Finds text that appears exactly once, within a single run of text.
function locate(body, find) {
  if (!find.trim()) throw new EditError('Say which text to look for.');
  const parts = split(body);
  const hits = [];
  parts.forEach((part, i) => {
    if (i % 2) return;
    const text = unescape(part);
    for (let at = text.indexOf(find); at >= 0; at = text.indexOf(find, at + find.length)) hits.push({ i, at, text });
  });
  if (!hits.length) throw new EditError(`Couldn't find "${find}" on that page. Copy the text exactly from get_page, within one line and one style (bold text is separate).`);
  if (hits.length > 1) throw new EditError(`"${find}" appears ${hits.length} times on that page. Include more of the text around it.`);
  return { parts, ...hits[0] };
}

export function replaceText(body, find, replacement) {
  const { parts, i, at, text } = locate(body, find);
  parts[i] = escape(text.slice(0, at) + replacement + text.slice(at + find.length));
  if (!parts[i].trim()) removeEmpty(parts, i);
  return parts.join('');
}

// Takes out the paragraph or list item whose only text was just deleted, along
// with any bold, italic or link tags around that text.
function removeEmpty(parts, i) {
  for (let a = i - 1, b = i + 1; b < parts.length; a -= 2, b += 2) {
    const tag = parts[a]?.match(/^<(p|li|strong|b|em|i|a|span)(\s[^>]*)?>$/i)?.[1].toLowerCase();
    if (!tag || parts[b].toLowerCase() !== `</${tag}>`) return;
    if (tag === 'p' || tag === 'li') {
      parts[a - 1] = parts[a - 1].replace(/\n$/, '');
      parts.fill('', a, b + 1);
      return;
    }
    if (parts[a - 1].trim() || parts[b + 1].trim()) return;
  }
}

// Adds a paragraph or list item after the one containing `after`.
export function insertAfter(body, after, added) {
  const { parts, i } = locate(body, after);
  for (let j = i + 1; j < parts.length; j += 2) {
    const tag = parts[j].match(/^<\/(p|li)>$/i)?.[1].toLowerCase();
    if (tag) {
      parts[j] += `\n<${tag}>${escape(added)}</${tag}>`;
      return parts.join('');
    }
  }
  throw new EditError('That text isn\'t in a paragraph or list, so nothing can be added after it.');
}

export function projectBody(credits, paragraphs) {
  const meta = credits.length ? `<div class="theme-meta-text">${credits.map(escape).join('<br />\n')}</div>\n` : '';
  return `${meta}${paragraphs.map(p => `<p>${escape(p)}</p>`).join('\n')}\n`;
}

// Adds credits above, and paragraphs below, whatever text a page already has.
export function addText({ fm, body }, credits, paragraphs) {
  if (fm.gallery) throw new EditError('That page only shows photos, so text on it wouldn\'t appear.');
  if (credits.length && fm.kind !== 'project') throw new EditError('Only project pages have credits. Add it as a paragraph instead.');
  if (credits.length && body.includes('theme-meta-text')) throw new EditError('That page already has credits. Change them with edit_text.');
  const [top, bottom] = [projectBody(credits, []), projectBody([], paragraphs)];
  return [credits.length && top.trim(), body.trim(), paragraphs.length && bottom.trim()].filter(Boolean).join('\n') + '\n';
}

// ---- The Projects grid

export const projectsOf = menu => menu.find(item => item.path === '/projects');

// Puts the grid in a new order. Every project now in it must be placed or hidden,
// so none can disappear by being forgotten.
export function arrangeGrid(menu, order, hide, titleOf) {
  const projects = projectsOf(menu);
  const now = new Map((projects.children ?? []).map(c => [c.page, c]));
  if (new Set(order).size !== order.length) throw new EditError('A project is listed twice.');
  const both = order.filter(p => hide.includes(p));
  if (both.length) throw new EditError(`Listed as both shown and hidden: ${both.join(', ')}.`);
  const missing = [...now.keys()].filter(p => !order.includes(p) && !hide.includes(p));
  if (missing.length) throw new EditError(`List every project in the grid, or hide it. Missing: ${missing.join(', ')}.`);
  projects.children = order.map(page => now.get(page) ?? { title: titleOf(page), page });
}

// ---- Photos

const rowsField = fm => (fm.gallery ? 'gallery' : 'collection');
export const rowsOf = fm => fm[rowsField(fm)] ?? [];
export const photosOf = fm => [fm.hero, fm.grid_image, ...rowsOf(fm).flat()].filter(p => p?.src);

// Applies photo changes, keeping each photo's description unless a new one is given.
export function setPhotos(fm, { banner, menu_photo, rows }) {
  const known = new Map(photosOf(fm).map(p => [p.src, p.alt]));
  const photo = ({ url, description }) => {
    const alt = description ?? known.get(url);
    return alt ? { src: url, alt } : { src: url };
  };
  const next = { ...fm };
  if (banner) next.hero = photo(banner);
  if (menu_photo) next.grid_image = photo(menu_photo);
  if (rows) next[rowsField(fm)] = rows.map(row => row.map(photo));
  const kept = new Set(photosOf(next).map(p => p.src));
  return { fm: next, removed: [...known.keys()].filter(src => !kept.has(src)) };
}

export function slugFor(title) {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  if (!slug) throw new EditError('The title needs at least one letter or number.');
  return slug;
}
