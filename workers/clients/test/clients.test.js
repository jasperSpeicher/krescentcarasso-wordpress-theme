// Runs the client pages, and the studio pages that feed them, against an in-memory
// database and bucket. Nothing here touches the network.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, test } from 'node:test';
import { crc32 } from 'node:zlib';
import * as studio from '../../editor/src/galleries.js';
import worker from '../src/index.js';
import * as store from '../src/store.js';
import { splitIntoParts, zip } from '../src/zip.js';

const HOST = 'https://clients.test';
const STUDIO = 'https://editor.test';
const schema = ['0001_galleries', '0002_lists'].map(f => fs.readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), 'utf8')).join('\n');
globalThis.FixedLengthStream = class { constructor() { return new TransformStream(); } };

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const prepare = sql => {
    const statement = db.prepare(sql);
    const bound = args => ({
      bind: (...a) => bound(a),
      first: async () => statement.get(...args) ?? null,
      all: async () => ({ results: statement.all(...args) }),
      run: async () => ({ meta: { changes: Number(statement.run(...args).changes) } }),
    });
    return bound([]);
  };
  return { prepare, batch: async all => { for (const s of all) await s.run(); } };
}

let env, files, waiting, mail;
beforeEach(() => {
  files = new Map();
  waiting = [];
  mail = [];
  const bucket = {
    put: async (key, body) => { const bytes = new Uint8Array(await new Response(body).arrayBuffer()); files.set(key, bytes); return { size: bytes.length }; },
    get: async key => files.has(key) ? { size: files.get(key).length, body: new Response(files.get(key)).body } : null,
    list: async ({ prefix }) => ({ objects: [...files.keys()].filter(k => k.startsWith(prefix)).slice(0, 2).map(key => ({ key })) }),
    delete: async keys => { for (const k of [keys].flat()) files.delete(k); },
  };
  const db = d1();
  env = { DB: db, PHOTOS: bucket, CLIENT_DB: db, CLIENT_PHOTOS: bucket, CLIENT_URL: HOST, STUDIO_URL: STUDIO, EMAIL: { send: async m => void mail.push(m) } };
});

const visit = (path, { method = 'GET', form, json, cookie = '', origin = HOST } = {}) => worker.fetch(new Request(HOST + path, {
  method: form || json ? 'POST' : method,
  headers: { Cookie: cookie, ...(form || json || method === 'POST' ? { Origin: origin } : {}) },
  body: json ? JSON.stringify(json) : form && new URLSearchParams(form),
}), env, { waitUntil: p => waiting.push(p) });
const inStudio = (path, body) => {
  const url = new URL(STUDIO + path);
  const headers = body instanceof Uint8Array ? { 'Content-Length': String(body.length) } : {};
  return studio.handle(new Request(url, { method: body === undefined ? 'GET' : 'POST', headers, body: body && !(body instanceof FormData) && !(body instanceof Uint8Array) ? new URLSearchParams(body) : body }), env, url);
};
const cookieOf = res => res.headers.get('Set-Cookie').split(';')[0];
const jpeg = text => new Uint8Array([0xff, 0xd8, 0xff, ...new TextEncoder().encode(text)]);

async function make(kind, names, settings = {}, open = true) {
  const home = (await inStudio('/galleries', { name: 'Arca', kind })).headers.get('Location');
  const id = home.split('/').pop();
  const photos = [];
  for (const name of names) {
    const original = jpeg(`original of ${name} ${photos.length}`);
    const form = new FormData();
    for (const [k, v] of Object.entries({ filename: name, width: 300, height: 200, crc: crc32(original) })) form.append(k, String(v));
    form.append('small', new File([jpeg('small')], 's.jpg'));
    form.append('large', new File([jpeg('large')], 'l.jpg'));
    const { id: photo } = await (await inStudio(`${home}/photos`, form)).json();
    if (kind === 'final') await inStudio(`${home}/photos/${photo}/original`, original);
    photos.push(photo);
  }
  if (Object.keys(settings).length) await inStudio(`${home}/settings`, { name: 'Arca', ...settings });
  if (open) await inStudio(`${home}/open`, {});
  return { id, home, link: `/g/${id}`, photos };
}
const pick = (g, i, change, options) => visit(`${g.link}/pick`, { json: { photo: g.photos[i], ...change }, cookie: g.me, ...options });
const join = async (g, email, fields) => cookieOf(await visit(`${g.link}/join`, { form: { email, ...fields } }));

test('a gallery is invisible until opened, and again once closed, expired or deleted', async () => {
  const g = await make('selects', ['a.jpg'], {}, false);
  assert.equal((await visit(g.link)).status, 404);
  await inStudio(`${g.home}/open`, {});
  assert.equal((await visit(g.link)).status, 200);
  assert.equal((await visit(`${g.link}/small/${g.photos[0]}`)).status, 200);
  assert.equal((await visit(`/g/${'0'.repeat(32)}`)).status, 404);

  await inStudio(`${g.home}/settings`, { name: 'Arca', expires_on: store.today() });
  assert.equal((await visit(g.link)).status, 200, 'it works through its last day');
  await inStudio(`${g.home}/settings`, { name: 'Arca', expires_on: '2020-01-01' });
  assert.equal((await visit(g.link)).status, 404);
  assert.equal((await visit(`${g.link}/small/${g.photos[0]}`)).status, 404);
  await inStudio(`${g.home}/settings`, { name: 'Arca' });
  await inStudio(`${g.home}/close`, {});
  assert.equal((await visit(g.link)).status, 404);

  const other = await make('selects', ['b.jpg']);
  await inStudio(`${g.home}/delete`, {});
  assert.equal(await store.getGallery(env.DB, g.id), null);
  assert.ok([...files.keys()].length && [...files.keys()].every(k => k.startsWith(other.id)), 'only its own photos are deleted');
  await assert.rejects(store.deleteGallery(env.DB, env.PHOTOS, ''));
});

test('a client picks up to the limit, adds notes and sends; Krescent is told', async () => {
  const g = await make('selects', ['DSCF1.jpg', 'DSCF2.JPG', 'DSCF3.jpg'], { pick_limit: 2 });
  assert.equal((await pick(g, 0, { picked: true })).status, 403, 'not before giving an email');
  const cookie = g.me = await join(g, 'Ana@b.co');
  assert.equal((await pick(g, 0, { picked: true })).status, 200);
  assert.equal((await pick(g, 1, { picked: true, note: 'Lovely <b>light</b>' })).status, 200);
  const third = await pick(g, 2, { picked: true });
  assert.equal(third.status, 409);
  assert.match((await third.json()).error, /up to 2/);
  assert.equal((await pick(g, 1, { picked: true })).status, 200, 'picking one twice is fine at the limit');
  await pick(g, 0, { picked: false });
  await pick(g, 2, { picked: true });

  const html = await (await visit(g.link, { cookie })).text();
  assert.ok(html.includes('Lovely') && !html.includes('<b>light'), 'notes are escaped');
  await visit(`${g.link}/send`, { form: {}, cookie });
  await Promise.all(waiting);
  assert.equal(mail.length, 1);
  assert.match(mail[0].text, /For Lightroom:\nDSCF2, DSCF3\n/);
  assert.equal((await pick(g, 0, { picked: true })).status, 409, 'sent picks are locked');
  await visit(`${g.link}/send`, { form: {}, cookie });
  assert.equal(mail.length, 1, 'sending twice tells her once');
  assert.match(await (await inStudio(g.home)).text(), /DSCF2, DSCF3/);
  await visit(`${g.link}/change`, { form: {}, cookie });
  assert.equal((await pick(g, 2, { picked: false })).status, 200);
});

test('each person has their own list, limit and sent state', async () => {
  const g = await make('selects', ['DSCF1.jpg', 'DSCF2.jpg'], { pick_limit: 1 });
  const ana = await join(g, 'ana@b.co', { photo: g.photos[0], picked: '1' });
  const ben = await join(g, 'ben@b.co');
  assert.equal((await pick(g, 1, { picked: true, note: 'mine' }, { cookie: ben })).status, 200, 'one person\'s picks don\'t use up another\'s');
  assert.ok(!(await (await visit(g.link, { cookie: ana })).text()).includes('mine'));
  await visit(`${g.link}/send`, { form: {}, cookie: ana });
  assert.equal((await pick(g, 1, { note: 'still open' }, { cookie: ben })).status, 200);
  assert.equal((await pick(g, 0, { note: 'x' }, { cookie: ana })).status, 409);

  const lists = await store.getLists(env.DB, g.id, await store.getPhotos(env.DB, g.id));
  assert.deepEqual(lists.map(l => [l.email, !!l.sent_at, store.lightroomList(l.photos)]), [['ana@b.co', true, 'DSCF1'], ['ben@b.co', false, 'DSCF2']]);
  assert.match(await (await inStudio(g.home)).text(), /ana@b\.co[^]*ben@b\.co/);
  assert.match(await (await inStudio('/galleries')).text(), /2 people picking, 1 sent/);

  const again = await join(g, 'ANA@b.co');
  assert.match(await (await visit(g.link, { cookie: again })).text(), /data-picked/, 'the same email comes back to its list');
  assert.equal((await pick(g, 0, { picked: true }, { cookie: ana.replace('ana', 'eve') })).status, 403, 'a changed cookie is refused');
  await inStudio(`${g.home}/photos/${g.photos[0]}/remove`, {});
  await inStudio(`${g.home}/delete`, {});
  assert.equal((await env.DB.prepare('SELECT (SELECT COUNT(*) FROM picks) + (SELECT COUNT(*) FROM lists) AS n').first()).n, 0);
});

test('picks are kept even if the email fails, or isn\'t set up', async () => {
  for (const EMAIL of [undefined, { send: async () => { throw new Error('no'); } }]) {
    const g = await make('selects', ['a.jpg']);
    env.EMAIL = EMAIL;
    g.me = await join(g, 'a@b.co');
    await pick(g, 0, { picked: true });
    assert.equal((await visit(`${g.link}/send`, { form: {}, cookie: g.me })).status, 303);
    await Promise.all(waiting);
    assert.ok((await store.getList(env.DB, g.id, 'a@b.co')).sent_at);
  }
});

test('other sites can\'t pick for a client, and one gallery can\'t reach another', async () => {
  const [a, b] = [await make('selects', ['a.jpg']), await make('selects', ['b.jpg'])];
  a.me = await join(a, 'a@b.co');
  assert.equal((await pick(a, 0, { picked: true }, { origin: 'https://evil.test' })).status, 403);
  await visit(`${a.link}/pick`, { json: { photo: b.photos[0], picked: true, note: 'x' }, cookie: a.me });
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM picks').first()).n, 0);
  assert.equal((await pick(b, 0, { picked: true }, { cookie: a.me })).status, 403, 'signing in covers one gallery');
  assert.equal((await visit(`${a.link}/small/${b.photos[0]}`)).status, 404);
});

test('a password covers the page and its photos, and guessing is cut off', async () => {
  const g = await make('selects', ['a.jpg'], { password: 'figs' });
  assert.match(await (await visit(g.link)).text(), /Enter the password/);
  assert.equal((await visit(`${g.link}/small/${g.photos[0]}`)).status, 403);
  assert.equal((await pick(g, 0, { picked: true })).status, 403);
  const cookie = cookieOf(await visit(`${g.link}/enter`, { form: { password: 'figs' } }));
  assert.equal((await visit(`${g.link}/small/${g.photos[0]}`, { cookie })).status, 200);
  assert.ok(!(await (await inStudio(g.home)).text()).includes('figs'));

  await inStudio(`${g.home}/settings`, { name: 'Arca', password: 'plums' });
  assert.equal((await visit(`${g.link}/small/${g.photos[0]}`, { cookie })).status, 403, 'a new password signs everyone out');
  for (let i = 0; i < 10; i++) assert.equal((await visit(`${g.link}/enter`, { form: { password: `no${i}` } })).status, 403);
  assert.match(await (await visit(`${g.link}/enter`, { form: { password: 'plums' } })).text(), /Too many tries/);
  await inStudio(`${g.home}/settings`, { name: 'Arca', no_password: '1' });
  assert.equal((await visit(`${g.link}/small/${g.photos[0]}`)).status, 200);
});

test('final photos need an email and PIN to download, and downloads are recorded', async () => {
  const g = await make('final', ['Dish 1.jpg', 'Café.jpg', 'dish 1.JPG'], { pin: '4821' });
  for (const p of [`/original/${g.photos[0]}`, '/zip/1']) assert.equal((await visit(g.link + p)).status, 303, 'not without unlocking');
  assert.match(await (await visit(`${g.link}/unlock`, { form: { email: 'a@b.co', pin: '1' } })).text(), /PIN isn&#39;t right/);
  const cookie = cookieOf(await visit(`${g.link}/unlock`, { form: { email: 'Ana.B@b.co', pin: '4821' } }));

  const one = await visit(`${g.link}/original/${g.photos[1]}`, { cookie });
  assert.match(one.headers.get('Content-Disposition'), /filename\*=UTF-8''Caf%C3%A9\.jpg/);
  assert.deepEqual(new Uint8Array(await one.arrayBuffer()), files.get(`${g.id}/${g.photos[1]}/original`));

  const all = await visit(`${g.link}/zip/1`, { cookie });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  fs.writeFileSync(path.join(dir, 'all.zip'), new Uint8Array(await all.arrayBuffer()));
  execFileSync('unzip', ['-tq', path.join(dir, 'all.zip')]);
  execFileSync('python3', ['-I', '-c', `
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
assert z.namelist() == ['Dish 1.jpg', 'Café.jpg', 'dish 1 (2).JPG'], z.namelist()
`, path.join(dir, 'all.zip')]);
  fs.rmSync(dir, { recursive: true });
  assert.equal((await visit(`${g.link}/zip/2`, { cookie })).status, 404);

  assert.deepEqual((await store.getDownloads(env.DB, g.id)).map(d => `${d.email} ${d.what}`).sort(), ['ana.b@b.co All photos', 'ana.b@b.co Café.jpg']);
  const forged = cookie.replace('ana~b', 'eve');
  assert.equal((await visit(`${g.link}/zip/1`, { cookie: forged })).status, 303);
  await inStudio(`${g.home}/settings`, { name: 'Arca', pin: '9999' });
  assert.equal((await visit(`${g.link}/zip/1`, { cookie })).status, 303, 'a new PIN ends old access');
});

test('selects can\'t be downloaded, and a half-uploaded final photo isn\'t shown', async () => {
  const s = await make('selects', ['a.jpg']);
  for (const p of [`/original/${s.photos[0]}`, '/zip/1']) assert.equal((await visit(s.link + p)).status, 404);
  const f = await make('final', ['a.jpg']);
  const [{ size, ...photo }] = await store.getPhotos(env.DB, f.id);
  await store.addPhoto(env.DB, f.id, { ...photo, filename: 'half.jpg', size: null });
  assert.ok(!(await (await visit(f.link)).text()).includes('half.jpg'));
  assert.match(await (await inStudio(f.home)).text(), /finish uploading/);
});

test('large deliveries split into parts, with exact sizes given up front', async () => {
  const photos = [900, 900, 300, 50, 2500, 10].map((size, i) => ({ id: String(i), size }));
  assert.deepEqual(splitIntoParts(photos, 1900).map(p => p.map(x => x.id).join('')), ['01', '23', '4', '5']);
  const bodies = ['one', 'three'].map(t => new TextEncoder().encode(t));
  const set = bodies.map((b, i) => ({ id: i, filename: `${i}.jpg`, size: b.length, crc: crc32(b) }));
  const run = async open => { const t = new TransformStream(); const z = zip(set, open); const w = z.writeTo(t.writable); return { z, out: new Response(t.readable).arrayBuffer(), w }; };
  const good = await run(async p => ({ size: bodies[p.id].length, body: new Response(bodies[p.id]).body }));
  assert.equal((await good.out).byteLength, good.z.length);
  const bad = await run(async () => null);
  await assert.rejects(bad.w);
  await assert.rejects(bad.out, 'a missing photo breaks the download rather than going unnoticed');
});

test('studio settings are checked', async () => {
  for (const bad of [{ name: '', kind: 'selects' }, { name: 'x', kind: 'other' }, { name: 'x', kind: 'selects', pick_limit: '0' }, { name: 'x', kind: 'final', expires_on: 'soon' }])
    await assert.rejects(inStudio('/galleries', bad), JSON.stringify(bad));
  const empty = await make('final', [], {}, false);
  await assert.rejects(inStudio(`${empty.home}/open`, {}), /Add photos/);
});
