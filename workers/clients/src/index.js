// What clients see. Anyone with a gallery's link can open it, plus its password if it
// has one. This Worker can't create, open or delete galleries: Krescent does that in
// the editor, behind her sign-in.

import * as pages from './pages.js';
import * as store from './store.js';
import { safeName, splitIntoParts, zip } from './zip.js';

const STUDIO = 'studio@krescentcarasso.com';
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

const cookie = (request, name) =>
  request.headers.get('Cookie')?.split(/;\s*/).find(c => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
const setCookie = (g, name, value) => `${name}=${value}; Path=/g/${g.id}; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`;

// Signed with the password or PIN's hash, so changing either signs everyone out.
const viewToken = g => store.sign(g, 'view', g.password);
const downloadToken = (g, email) => store.sign(g, 'download', g.pin, email);

const pickToken = (g, email) => store.sign(g, 'pick', email);

// Who a signed cookie belongs to: 'download' for finals, 'picks' for selects.
async function emailOf(request, g, name, tokenFor) {
  const [encoded, token] = cookie(request, name).split('.');
  if (!token) return null;
  let email;
  try { email = decodeURIComponent(encoded.replace(/~/g, '.')); } catch { return null; }
  return token === await tokenFor(g, email) ? email : null;
}
const downloaderOf = (request, g) => emailOf(request, g, 'download', downloadToken);
const emailCookie = async (g, name, email, tokenFor) => setCookie(g, name, `${encodeURIComponent(email).replace(/\./g, '~')}.${await tokenFor(g, email)}`);

const attachment = name => `attachment; filename="${safeName(name).replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safeName(name)).replace(/'/g, '%27')}`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const [, id, action = '', arg = ''] = url.pathname.match(/^\/g\/([0-9a-f]{32})(?:\/([a-z]+)(?:\/([0-9a-z]+))?)?$/) ?? [];
    const g = id && await store.getGallery(env.DB, id);
    if (!g || !g.is_open || store.isExpired(g)) return pages.unavailable();
    const home = `/g/${g.id}`;
    const post = request.method === 'POST';
    if (post && request.headers.get('Origin') !== url.origin) return new Response('Forbidden.', { status: 403 });
    if (!post && request.method !== 'GET') return new Response(null, { status: 405 });
    if (post && Number(request.headers.get('Content-Length') ?? 0) > 20000) return new Response('Too large.', { status: 413 });
    const back = (headers, to = '#gallery') => new Response(null, { status: 303, headers: { Location: home + to, ...headers } });

    if (post && action === 'enter') {
      if (await store.tooManyGuesses(env.DB, g.id)) return pages.password(g, 'Too many tries. Wait 15 minutes, then try again.');
      const guess = String((await request.formData()).get('password') ?? '');
      if (!g.password || await store.sign(g, 'password', guess) === g.password) return back({ 'Set-Cookie': setCookie(g, 'view', await viewToken(g)) }, '');
      await store.wrongGuess(env.DB, g.id);
      return pages.password(g, 'That password isn\'t right.');
    }
    if (g.password && cookie(request, 'view') !== await viewToken(g)) return action ? new Response('Not signed in.', { status: 403 }) : pages.password(g);

    const image = async (photoId, size, headers) => {
      const object = await env.PHOTOS.get(store.photoKey(g.id, photoId, size));
      return object ? new Response(object.body, { headers: { 'Content-Length': String(object.size), 'X-Content-Type-Options': 'nosniff', ...headers } }) : new Response('Not found.', { status: 404 });
    };

    const me = g.kind === 'selects' ? await emailOf(request, g, 'picks', pickToken) : null;
    const list = me && await store.getList(env.DB, g.id, me);

    if (!post) {
      if (!action) {
        const photos = await store.getPhotos(env.DB, g.id);
        if (g.kind === 'selects') return pages.gallery(g, me ? await store.getPicks(env.DB, g.id, me, photos) : photos, { list });
        return pages.gallery(g, photos, { downloader: await downloaderOf(request, g), parts: splitIntoParts(photos) });
      }
      if ((action === 'small' || action === 'large') && arg)
        return image(arg, action, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' });

      if (g.kind === 'final' && (action === 'original' || action === 'zip')) {
        const email = await downloaderOf(request, g);
        if (!email) return back();
        if (action === 'original') {
          const photo = await store.getPhoto(env.DB, g.id, arg);
          if (!photo?.size) return new Response('Not found.', { status: 404 });
          await store.logDownload(env.DB, g.id, email, photo.filename);
          return image(photo.id, 'original', { 'Content-Type': 'application/octet-stream', 'Content-Disposition': attachment(photo.filename), 'Cache-Control': 'no-store' });
        }
        const parts = splitIntoParts(await store.getPhotos(env.DB, g.id));
        const part = parts[Number(arg) - 1];
        if (!part) return new Response('Not found.', { status: 404 });
        const suffix = parts.length > 1 ? ` (${arg} of ${parts.length})` : '';
        await store.logDownload(env.DB, g.id, email, `All photos${suffix}`);
        const file = zip(part, p => env.PHOTOS.get(store.photoKey(g.id, p.id, 'original')));
        const { readable, writable } = new FixedLengthStream(file.length);
        ctx.waitUntil(file.writeTo(writable).catch(e => console.error('zip', e?.message)));
        return new Response(readable, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': attachment(`${g.name}${suffix}.zip`), 'Cache-Control': 'no-store' } });
      }
    }

    if (post && g.kind === 'final' && action === 'unlock') {
      const photos = await store.getPhotos(env.DB, g.id);
      let photo;
      const again = error => pages.gallery(g, photos, { error, photo, parts: splitIntoParts(photos) });
      if (await store.tooManyGuesses(env.DB, g.id)) return again('Too many tries. Wait 15 minutes, then try again.');
      const form = await request.formData();
      photo = photos.find(p => p.id === form.get('photo'))?.id;
      const email = String(form.get('email') ?? '').trim().toLowerCase();
      if (!EMAIL.test(email) || email.length > 254) return again('Enter your email address.');
      if (g.pin && await store.sign(g, 'pin', String(form.get('pin') ?? '').trim()) !== g.pin) {
        await store.wrongGuess(env.DB, g.id);
        return again('That PIN isn\'t right.');
      }
      return back({ 'Set-Cookie': await emailCookie(g, 'download', email, downloadToken) }, photo ? `#photo-${photo}` : '#get');
    }

    if (post && g.kind === 'selects') {
      if (action === 'join') {
        const photos = await store.getPhotos(env.DB, g.id);
        const form = await request.formData();
        const email = String(form.get('email') ?? '').trim().toLowerCase();
        if (!EMAIL.test(email) || email.length > 254) return pages.gallery(g, photos, { error: 'Enter your email address.' });
        await store.startList(env.DB, g.id, email);
        // The photo they were picking, or adding a note to, when asked who they are.
        const photo = photos.find(p => p.id === form.get('photo'))?.id;
        if (photo && form.get('picked') && !(await store.getList(env.DB, g.id, email)).sent_at) await store.pick(env.DB, g, email, photo, true);
        return back({ 'Set-Cookie': await emailCookie(g, 'picks', email, pickToken) }, photo ? `#${form.get('view') ? 'view' : 'photo'}-${photo}` : '#gallery');
      }
      if (!list) return action === 'pick' ? Response.json({ error: 'Reload the page and enter your email first.' }, { status: 403 }) : back();
      if (action === 'pick') {
        if (list.sent_at) return Response.json({ error: 'These picks were already sent. Reload the page to change them.' }, { status: 409 });
        const { photo, picked, note } = await request.json().catch(() => ({}));
        if (typeof photo !== 'string') return Response.json({ error: 'Not saved.' }, { status: 400 });
        if (typeof note === 'string') await store.setNote(env.DB, g.id, me, photo, note.trim().slice(0, 1000));
        if (typeof picked === 'boolean' && !(await store.pick(env.DB, g, me, photo, picked)))
          return Response.json({ error: `You can pick up to ${g.pick_limit}. Take one out to add another.` }, { status: 409 });
        return Response.json({ ok: true });
      }
      if (action === 'send' && !list.sent_at) {
        const photos = await store.getPicks(env.DB, g.id, me, await store.getPhotos(env.DB, g.id));
        if (!photos.some(p => p.picked)) return back();
        await store.markSent(env.DB, g.id, me);
        ctx.waitUntil(tellKrescent(env, g, me, photos));
        return back();
      }
      if (action === 'change') await store.markSent(env.DB, g.id, me, false);
      return back();
    }
    return new Response('Not found.', { status: 404 });
  },
};

// The picks are already saved, so a failed email only means she isn't told.
async function tellKrescent(env, g, email, photos) {
  const picks = photos.filter(p => p.picked);
  const notes = photos.filter(p => p.note).map(p => `${p.filename}${p.picked ? '' : ' (not picked)'}: ${p.note}`);
  try {
    await env.EMAIL?.send({
      to: STUDIO,
      from: { email: STUDIO, name: 'Client galleries' },
      subject: `${g.name}: ${picks.length} picked`.replace(/[\r\n]/g, ' '),
      text: `${g.name}: ${email} sent their picks, ${picks.length} of ${photos.length} photos.\n\nFor Lightroom:\n${store.lightroomList(photos)}\n${notes.length ? `\nNotes:\n${notes.join('\n')}\n` : ''}\nSee them: ${env.STUDIO_URL}/galleries/${g.id}\n`,
    });
  } catch (e) {
    console.error('email', e.message);
  }
}
