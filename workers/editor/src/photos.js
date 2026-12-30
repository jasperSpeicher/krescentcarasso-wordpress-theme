// Photos in the R2 bucket. Each upload is a full-size JPEG plus a small copy
// that lets the chat see what it's arranging.

import { EditError } from './content.js';

const MAX_PHOTO = 15 * 1024 * 1024;
const MAX_THUMB = 300 * 1024;
const MAX_CHAT_FILE = 20 * 1024 * 1024; // the most Cloudflare Images takes
const CHATGPT_FILES = /^https:\/\/([a-z0-9-]+\.)*oaiusercontent\.com\//;
const WORDPRESS = /^https:\/\/krescentcarasso\.com\/wp-content\/uploads\/\d{4}\/\d{2}\/[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*\.(jpe?g|png)$/i;
const KEY = /^photos\/\d{4}-\d{2}\/[a-z0-9-]+\.jpg$/;

const isJpeg = bytes => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
const thumbKey = key => key.replace(/^photos\//, 'thumbs/');

export async function savePhoto(env, form) {
  const [photo, thumb] = [form.get('photo'), form.get('thumb')];
  if (!(photo instanceof File) || !(thumb instanceof File)) throw new EditError('No photo was received.');
  if (photo.size > MAX_PHOTO || thumb.size > MAX_THUMB) throw new EditError('That photo is too large.');
  const [full, small] = await Promise.all([photo, thumb].map(async f => new Uint8Array(await f.arrayBuffer())));
  if (!isJpeg(full) || !isJpeg(small)) throw new EditError('That file isn\'t a photo this page can use.');
  return store(env, photo.name, full, small);
}

async function store(env, filename, full, small) {
  const name = filename.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  const key = `photos/${new Date().toISOString().slice(0, 7)}/${[name, crypto.randomUUID().slice(0, 8)].filter(Boolean).join('-')}.jpg`;
  const options = { httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' } };
  await env.PHOTOS.put(thumbKey(key), small, options);
  await env.PHOTOS.put(key, full, options);
  return env.PHOTO_BASE_URL + key;
}

// A photo dropped into ChatGPT, which passes a temporary link to it. Re-encoding
// proves it's an image and drops its hidden data, such as location.
export async function saveChatPhoto(env, { download_url, file_name }) {
  if (!CHATGPT_FILES.test(download_url)) {
    const host = URL.canParse(download_url) ? new URL(download_url).host : 'an unreadable address';
    throw new EditError(`Only files from ChatGPT are accepted, not from ${host}. Use the photo page instead.`);
  }
  const response = await fetch(download_url, { redirect: 'manual' });
  if (!response.ok) throw new EditError('ChatGPT\'s copy of the photo couldn\'t be opened. Attach it again.');
  const original = await readUpTo(response.body, MAX_CHAT_FILE);
  const jpeg = async (bytes, size, quality) => {
    try {
      const out = await env.IMAGES.input(new Blob([bytes]).stream())
        .transform({ width: size, height: size, fit: 'scale-down' }).output({ format: 'image/jpeg', quality });
      return new Uint8Array(await out.response().arrayBuffer());
    } catch (e) {
      console.error('resize', e.message);
      throw new EditError('That file couldn\'t be read as a photo.');
    }
  };
  const full = await jpeg(original, 2560, 92);
  return store(env, file_name ?? '', full, await jpeg(full, 480, 75));
}

async function readUpTo(stream, max) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > max) throw new EditError('That photo is over 20 MB. Use the photo page, which shrinks it first.');
    chunks.push(chunk);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

export async function recentPhotos(env, count) {
  const all = [];
  let cursor;
  do {
    const page = await env.PHOTOS.list({ prefix: 'photos/', cursor });
    all.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  const recent = all.sort((a, b) => b.uploaded - a.uploaded).slice(0, count);
  return Promise.all(recent.map(async o => {
    const thumb = await env.PHOTOS.get(thumbKey(o.key));
    return { url: env.PHOTO_BASE_URL + o.key, uploaded: o.uploaded, thumb: thumb && new Uint8Array(await thumb.arrayBuffer()) };
  }));
}

// Pages may only show photos that exist, in her bucket or on the old site.
export async function checkPhoto(env, url) {
  const key = url.startsWith(env.PHOTO_BASE_URL) ? url.slice(env.PHOTO_BASE_URL.length) : null;
  if (key && KEY.test(key) && (await env.PHOTOS.head(key))) return;
  if (WORDPRESS.test(url) && (await fetch(url, { method: 'HEAD', redirect: 'manual' })).ok) return;
  throw new EditError(`${url} isn't one of the site's photos. Use an address from recent_photos or get_page.`);
}
