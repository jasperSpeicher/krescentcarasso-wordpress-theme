// Runs the whole Worker against an in-memory GitHub and photo bucket, using the
// site's real content files. Nothing here touches the network.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, test } from 'node:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import * as content from '../src/content.js';
import worker from '../src/index.js';

const TEAM = 'https://test.cloudflareaccess.com';
const HOST = 'https://editor.test';
const repo = new URL('../../../', import.meta.url);
const { publicKey, privateKey } = await generateKeyPair('RS256');
const { privateKey: strangerKey } = await generateKeyPair('RS256');
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };

const siteFiles = Object.fromEntries([
  ...fs.readdirSync(new URL(content.PAGES, repo)).map(n => `${content.PAGES}/${n}`), content.MENU,
].map(p => [p, fs.readFileSync(new URL(p, repo), 'utf8')]));

let commits, branches, bucket, env, resized;
const json = (body, status = 200) => Response.json(body, { status });

const contains = (sha, old) => sha === old || !!commits[sha]?.parents?.some(p => contains(p, old));

function fakeGitHub(method, path, body) {
  let m;
  if ((m = path.match(/^\/git\/ref\/heads\/(.+)$/))) return branches[m[1]] ? json({ object: { sha: branches[m[1]] } }) : json({}, 404);
  if ((m = path.match(/^\/contents\/(.+)\?ref=(.+)$/))) {
    const files = commits[m[2]].files;
    if (m[1] in files) return json({ content: Buffer.from(files[m[1]]).toString('base64') });
    const names = Object.keys(files).filter(f => f.startsWith(`${m[1]}/`)).map(f => ({ name: f.split('/').pop() }));
    return names.length ? json(names) : json({}, 404);
  }
  if ((m = path.match(/^\/git\/commits\/(.+)$/))) return json({ tree: { sha: m[1] } });
  if ((m = path.match(/^\/commits\?sha=(.+)&path=(.+)&per_page=20$/))) {
    const out = [];
    for (let sha = branches[m[1]]; sha; sha = commits[sha].parents?.[0]) {
      const parent = commits[sha].parents?.[0];
      if (commits[sha].files[m[2]] !== commits[parent]?.files[m[2]]) out.push({ sha, commit: { message: commits[sha].message ?? 'start', committer: { date: '2026-12-01' } } });
    }
    return json(out);
  }
  if (path === '/git/trees') {
    const sha = `t${Object.keys(commits).length}`;
    commits[sha] = { files: { ...commits[body.base_tree].files, ...Object.fromEntries(body.tree.map(t => [t.path, t.content])) } };
    return json({ sha });
  }
  if (path === '/git/commits') {
    const sha = `c${Object.keys(commits).length}`;
    commits[sha] = { files: commits[body.tree].files, message: body.message, parents: body.parents };
    return json({ sha });
  }
  if (path === '/git/refs') { branches[body.ref.replace('refs/heads/', '')] = body.sha; return json({}); }
  if ((m = path.match(/^\/git\/refs\/heads\/(.+)$/))) {
    if (method === 'DELETE') { delete branches[m[1]]; return new Response(null, { status: 204 }); }
    if (!body.force && !contains(body.sha, branches[m[1]])) return json({}, 422);
    branches[m[1]] = body.sha;
    return json({});
  }
  if ((m = path.match(/^\/compare\/(.+)\.\.\.(.+)$/))) {
    const [a, b] = [commits[branches[m[1]]].files, commits[m[2]].files];
    return json({ ahead_by: contains(branches[m[1]], m[2]) ? 0 : 1, files: Object.keys(b).filter(f => a[f] !== b[f]).map(f => ({ filename: f, status: f in a ? 'modified' : 'added', patch: b[f] })) });
  }
  if (path === '/merges') { branches[body.base] = body.head; return json({}); }
  throw new Error(`unexpected ${method} ${path}`);
}

beforeEach(() => {
  commits = { base: { files: { ...siteFiles } } };
  branches = { live: 'base' };
  bucket = new Map();
  resized = [];
  env = {
    ACCESS_TEAM_DOMAIN: TEAM, ACCESS_MCP_AUD: 'mcp', ACCESS_PAGES_AUD: 'pages', GITHUB_TOKEN: 'x', GITHUB_REPO: 'o/r',
    LIVE_BRANCH: 'live', PREVIEW_URL: 'https://draft.test', PHOTO_BASE_URL: 'https://photos.test/',
    IMAGES: {
      input: stream => ({ transform: t => ({ output: async o => {
        const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
        if (bytes[0] !== 0xff) throw new Error('not an image');
        resized.push([t.width, o.format]);
        return { response: () => new Response(jpeg()) };
      } }) }),
    },
    PHOTOS: {
      put: async (key, bytes) => void bucket.set(key, { key, bytes, uploaded: new Date(1e12 + bucket.size) }),
      head: async key => bucket.get(key) ?? null,
      get: async key => bucket.has(key) ? { arrayBuffer: async () => bucket.get(key).bytes.buffer } : null,
      list: async ({ prefix }) => ({ objects: [...bucket.values()].filter(o => o.key.startsWith(prefix)), truncated: false }),
    },
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input?.url ?? input);
    if (url === `${TEAM}/cdn-cgi/access/certs`) return json({ keys: [jwk] });
    const gh = 'https://api.github.com/repos/o/r';
    if (url.startsWith(gh)) return fakeGitHub(init.method, url.slice(gh.length), init.body && JSON.parse(init.body));
    if (url.startsWith('https://files.oaiusercontent.com/')) {
      assert.equal(init.redirect, 'manual');
      if (url.endsWith('/gone')) return new Response(null, { status: 404 });
      return new Response(url.endsWith('/huge') ? jpeg(21 * 1024 * 1024) : url.endsWith('/text') ? 'hello' : jpeg());
    }
    throw new Error(`unexpected fetch ${url}`);
  };
});

const token = (aud, { key = privateKey, issuer = TEAM, exp = '5m' } = {}) => new SignJWT({ email: 'k@example.com' })
  .setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(issuer).setAudience(aud).setIssuedAt().setExpirationTime(exp).sign(key);
const request = async (path, { aud = 'pages', jwt, headers, ...init } = {}) => worker.fetch(new Request(HOST + path, {
  ...init, headers: { 'Cf-Access-Jwt-Assertion': jwt ?? await token(aud), ...headers },
}), env);
const rpc = async (method, params = {}, options = {}) => request('/mcp', {
  aud: 'mcp', method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, ...options,
});
const call = async (name, args = {}) => (await (await rpc('tools/call', { name, arguments: args })).json()).result;
const post = (path, fields, origin = HOST) => request(path, { method: 'POST', body: new URLSearchParams(fields), headers: { Origin: origin } });
const draft = slug => commits[branches['staging']].files[`${content.PAGES}/${slug}.md`];
const getPage = async slug => JSON.parse((await call('get_page', { page: slug })).content[0].text);
const jpeg = (n = 10) => new Uint8Array([0xff, 0xd8, 0xff, ...Array(n).fill(1)]);
const upload = (photo = jpeg(), name = 'Beach Day.JPG', origin = HOST) => {
  const body = new FormData();
  body.append('photo', new File([photo], name));
  body.append('thumb', new File([jpeg()], 'thumb.jpg'));
  return request('/photos', { method: 'POST', body, headers: { Origin: origin } });
};

test('refuses anyone Access did not sign in', async () => {
  const bad = [
    'nonsense', await token('mcp', { key: strangerKey }), await token('other-app'),
    await token('mcp', { issuer: 'https://evil.cloudflareaccess.com' }), await token('mcp', { exp: '-1m' }),
  ];
  for (const jwt of bad) assert.equal((await rpc('tools/list', {}, { jwt })).status, 403);
  assert.equal((await worker.fetch(new Request(`${HOST}/review`), env)).status, 403);
});

test('refuses everything until Access is set up', async () => {
  for (const gap of [{ ACCESS_TEAM_DOMAIN: '' }, { ACCESS_MCP_AUD: '' }, { ACCESS_PAGES_AUD: 'mcp' }]) {
    const saved = { ...env };
    Object.assign(env, gap);
    assert.equal((await rpc('tools/list')).status, 403);
    env = saved;
  }
});

test('a chat\'s sign-in opens the tools but not the pages, and the reverse', async () => {
  for (const path of ['/review', '/photos']) assert.equal((await request(path, { aud: 'mcp' })).status, 403);
  assert.equal((await rpc('tools/list', {}, { jwt: await token('pages') })).status, 403);
});

test('chat has no way to publish, discard or delete', async () => {
  const { result } = await (await rpc('tools/list')).json();
  assert.deepEqual(result.tools.map(t => t.name).sort(),
    ['add_text', 'arrange_projects', 'client_picks', 'create_client_gallery', 'create_project', 'edit_text', 'get_page', 'list_client_galleries', 'list_pages', 'page_history', 'recent_photos', 'rename_project',
      'restore_page', 'see_photos', 'set_grid_width', 'set_photos', 'upload_photos']);
});

test('every page can be read, and rewriting one changes nothing', async () => {
  for (const [path, text] of Object.entries(siteFiles)) {
    if (path === content.MENU) assert.equal(content.writeMenu(content.readMenu(text)), text);
    else {
      assert.equal(content.writePage(content.readPage(text)), text);
      await getPage(path.split('/').pop().replace('.md', ''));
    }
  }
  assert.equal(JSON.parse((await call('list_pages')).content[0].text).pages.length, Object.keys(siteFiles).length - 1);
});

test('text edits go to the draft only, and HTML is escaped', async () => {
  await call('edit_text', { page: 'about', find: 'Bay Area-based', replace_with: '<img src=x onerror=alert(1)>' });
  assert.equal(branches.live, 'base');
  assert.match(draft('about'), /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(draft('about'), /<img src=x/);

  await call('edit_text', { page: 'clients', find: 'The Perennial', add_after: 'A & B <script>' });
  assert.match(draft('clients'), /<li>The Perennial<\/li>\n<li>A &amp; B &lt;script&gt;<\/li>/);
  assert.match(draft('about'), /onerror/, 'the second edit builds on the first');
});

test('deleting all of a paragraph or list item leaves nothing behind', async () => {
  const about = content.readPage(siteFiles[`${content.PAGES}/about.md`]).body;
  for (const [before, tag] of [['<ul>\n<li>One</li>\n<li>Two</li>\n</ul>', 'li'], ['<p class="x">One</p>\n<p>Two</p>', 'p'], ['<p>One</p>\n<p><strong>Two</strong></p>', 'p']]) {
    const after = content.replaceText(before, 'Two', '');
    assert.equal(after, before.replace(/\n<(li|p)>(<strong>)?Two(<\/strong>)?<\/(li|p)>/, ''), tag);
  }
  assert.equal(content.replaceText('<p>One two</p>', ' two', ''), '<p>One</p>');
  assert.equal(content.replaceText('<p>One <b>two</b></p>', 'two', ''), '<p>One <b></b></p>');
  assert.equal(content.replaceText('<div>One</div>', 'One', ''), '<div></div>');

  await call('edit_text', { page: 'about', find: 'Bay Area-based', add_after: 'A test line.' });
  await call('edit_text', { page: 'about', find: 'A test line.', replace_with: '' });
  assert.equal(content.readPage(draft('about')).body, about);
});

test('text that is missing or ambiguous is refused, with nothing saved', async () => {
  assert.ok((await call('edit_text', { page: 'about', find: 'no such words', replace_with: 'x' })).isError);
  assert.match((await call('edit_text', { page: 'about', find: 'the', replace_with: 'x' })).content[0].text, /appears \d+ times/);
  assert.ok((await call('edit_text', { page: 'about', find: 'max-width', replace_with: 'x' })).isError, 'styles are not text');
  assert.equal(branches['staging'], undefined);
});

test('page names can\'t reach other files', async () => {
  for (const page of ['../menu', '../../src/index', 'arca.md', 'a/b', '', 'x\ny']) {
    assert.ok((await call('edit_text', { page, find: 'a', replace_with: 'b' })).isError, page);
  }
  assert.ok(!content.isWritable('next/src/app/page.ts'));
  assert.ok(!content.isWritable('next/content/pages/../../src/a.md'));
});

test('an uploaded photo can be seen and added to a page', async () => {
  const { url } = await (await upload()).json();
  assert.match(url, /^https:\/\/photos\.test\/photos\/\d{4}-\d{2}\/beach-day-[0-9a-f]{8}\.jpg$/);
  const seen = await call('recent_photos');
  assert.equal(seen.content[1].text.split(' ')[0], url);
  assert.equal(seen.content[2].type, 'image');

  const { rows } = await getPage('arca');
  const result = await call('set_photos', { page: 'arca', rows: [[{ url, description: 'A beach' }], ...rows] });
  assert.match(result.content[0].text, /1 photo\(s\) added/);
  const { fm } = content.readPage(draft('arca'));
  assert.deepEqual(fm.collection[0], [{ src: url, alt: 'A beach' }]);
  assert.deepEqual(fm.collection.slice(1), content.readPage(siteFiles[`${content.PAGES}/arca.md`]).fm.collection);
});

test('ChatGPT can pass photos straight from the chat', async () => {
  const { result } = await (await rpc('tools/list')).json();
  const tool = result.tools.find(t => t.name === 'upload_photos');
  assert.deepEqual(tool._meta['openai/fileParams'], ['photos']);
  const { properties, required } = tool.inputSchema.properties.photos.items;
  assert.deepEqual(Object.keys(properties).sort(), ['download_url', 'file_id', 'file_name', 'mime_type']);
  assert.deepEqual(required.sort(), ['download_url', 'file_id']);

  const file = (download_url, file_name) => ({ download_url, file_id: 'file_1', file_name });
  const sent = await call('upload_photos', { photos: [file('https://files.oaiusercontent.com/ok', 'Beach Day.HEIC')] });
  const url = sent.content[0].text.split(': ')[1];
  assert.equal(sent.content[1].type, 'image', 'the chat sees what it uploaded');
  assert.match(url, /^https:\/\/photos\.test\/photos\/\d{4}-\d{2}\/beach-day-[0-9a-f]{8}\.jpg$/);
  assert.deepEqual(resized, [[3000, 'image/jpeg'], [480, 'image/jpeg']]);
  assert.equal(branches['staging'], undefined, 'uploading changes no page');
  assert.ok(!(await call('set_photos', { page: 'arca', banner: { url } })).isError);
});

test('chat uploads must be photos from ChatGPT, and a sensible size', async () => {
  const urls = ['https://evil.test/a.jpg', 'http://files.oaiusercontent.com/ok', 'https://oaiusercontent.com.evil.test/a', 'https://evil-oaiusercontent.com/a',
    'https://x@evil.test/.oaiusercontent.com/', 'https://files.oaiusercontent.com@evil.test/', 'not a link',
    'https://files.oaiusercontent.com/gone', 'https://files.oaiusercontent.com/huge', 'https://files.oaiusercontent.com/text'];
  const text = (await call('upload_photos', { photos: urls.map(download_url => ({ download_url, file_id: 'f' })) })).content.map(c => c.text).join('\n');
  assert.equal(text.match(/^f: not uploaded\./gm)?.length, urls.length, text);
  assert.equal(bucket.size, 0);
});

test('the old site\'s photos can be used on any page', async () => {
  const key = 'uploads/2016/12/arca-52.jpg';
  bucket.set(key, { key, bytes: jpeg(), uploaded: new Date() });
  assert.ok(!(await call('set_photos', { page: 'ovo', banner: { url: `https://photos.test/${key}` } })).isError);
  assert.equal((await call('recent_photos')).content.length, 1, 'but they aren\'t listed as uploads');
});

test('the chat can look at any photo on the site, and the small copy is kept', async () => {
  const key = 'uploads/2016/12/arca-52.jpg';
  bucket.set(key, { key, bytes: jpeg(), uploaded: new Date() });
  for (let i = 0; i < 2; i++) {
    const { content: [line, image] } = await call('see_photos', { urls: [`https://photos.test/${key}`] });
    assert.equal(line.text, `https://photos.test/${key}`);
    assert.equal(image.type, 'image');
  }
  assert.equal(resized.length, 1);
  assert.ok((await call('see_photos', { urls: ['https://evil.test/a.jpg'] })).isError);
});

test('a pile of 60 photos can be seen in parts and put on a page together', async () => {
  for (let i = 0; i < 60; i++) await upload(jpeg(), `p${i}.jpg`);
  const urls = [];
  for (const skip of [0, 20, 40]) urls.push(...(await call('recent_photos', { count: 20, skip })).content.filter(c => / \(uploaded /.test(c.text)).map(c => c.text.split(' ')[0]));
  assert.equal(new Set(urls).size, 60);
  assert.ok(!(await call('set_photos', { page: 'arca', rows: urls.map(url => [{ url }]) })).isError);
  assert.equal(content.readPage(draft('arca')).fm.collection.length, 60);
});

test('photos from elsewhere are refused', async () => {
  const urls = ['https://evil.test/a.jpg', 'https://photos.test/photos/2026-01/nope-12345678.jpg', 'https://photos.test/../x.jpg', 'https://photos.test/uploads/2016/12/nope.jpg',
    'https://krescentcarasso.com/wp-content/uploads/2020/01/missing.jpg', 'https://krescentcarasso.com/wp-content/uploads/../../wp-login.php', 'javascript:alert(1)'];
  for (const url of urls) assert.ok((await call('set_photos', { page: 'arca', banner: { url } })).isError, url);
  assert.equal(branches['staging'], undefined);
});

test('dropping a photo from a page is reported', async () => {
  const { rows } = await getPage('home');
  const result = await call('set_photos', { page: 'home', rows: rows.slice(1) });
  assert.match(result.content[0].text, /no longer on this page/);
  assert.ok(content.readPage(draft('home')).fm.gallery, 'the home page keeps its own kind of rows');
});

test('uploads must be photos, a sensible size, and from our own page', async () => {
  assert.equal((await upload(new TextEncoder().encode('<svg onload=alert(1)>'))).status, 400);
  assert.equal((await upload(jpeg(15 * 1024 * 1024))).status, 400);
  assert.equal((await upload(jpeg(), 'a.jpg', 'https://evil.test')).status, 403);
  assert.equal(bucket.size, 0);
});

test('a new project gets a page and the first place in the menu', async () => {
  await call('create_project', { title: 'Café Zoë', credits: ['Client: Café Zoë'], paragraphs: ['Hello <b>there</b>'] });
  assert.equal(draft('cafe-zoe'), '---\ntitle: Café Zoë\nkind: project\n---\n<div class="theme-meta-text">Client: Café Zoë</div>\n<p>Hello &lt;b&gt;there&lt;/b&gt;</p>\n');
  const menu = content.readMenu(commits[branches['staging']].files[content.MENU]);
  assert.deepEqual(menu.find(i => i.path === '/projects').children[0], { title: 'Café Zoë', page: 'cafe-zoe' });
  assert.ok((await call('create_project', { title: 'Arca' })).isError);
});

test('the projects grid can be made wider or narrower, leaving the projects alone', async () => {
  const { content: [{ text }] } = await call('set_grid_width', { columns: 5 });
  assert.match(text, /5 across/);
  assert.match(text, /draft\.test\/projects\n/);
  const before = content.readMenu(siteFiles[content.MENU]).find(i => i.path === '/projects');
  const after = content.readMenu(commits[branches['staging']].files[content.MENU]).find(i => i.path === '/projects');
  assert.deepEqual(after, { ...before, columns: 5 });
  assert.ok((await call('set_grid_width', { columns: 0 })).isError);
});

const grid = () => content.projectsOf(content.readMenu(commits[branches['staging']].files[content.MENU])).children;

test('projects can be reordered, hidden and brought back, and none is lost by accident', async () => {
  const before = content.projectsOf(content.readMenu(siteFiles[content.MENU])).children;
  const all = before.map(c => c.page);
  assert.match((await call('arrange_projects', { order: all.slice(1) })).content[0].text, new RegExp(`Missing: ${all[0]}`));
  assert.ok((await call('arrange_projects', { order: ['about', ...all] })).isError, 'only projects go in the grid');
  assert.equal(branches['staging'], undefined);

  const order = ['arca', ...all.filter(p => p !== 'arca' && p !== 'ovo')];
  assert.match((await call('arrange_projects', { order, hide: ['ovo'] })).content[0].text, /Hidden: ovo/);
  assert.deepEqual(grid().map(c => c.page), order);
  assert.equal(draft('ovo'), siteFiles[`${content.PAGES}/ovo.md`], 'the page itself stays');
  const listed = JSON.parse((await call('list_pages')).content[0].text).pages;
  assert.equal(listed.find(p => p.page === 'arca').place_in_grid, 1);
  assert.equal(listed.find(p => p.page === 'ovo').place_in_grid, 'hidden');

  await call('arrange_projects', { order: all });
  assert.deepEqual(grid(), before);
});

test('renaming a project changes its page and the grid', async () => {
  await call('rename_project', { page: 'ovo', title: 'Ovo Wines' });
  assert.equal(content.readPage(draft('ovo')).fm.title, 'Ovo Wines');
  assert.equal(grid().find(c => c.page === 'ovo').title, 'Ovo Wines');
  assert.ok((await call('rename_project', { page: 'about', title: 'x' })).isError);
});

test('text can be added to a page that has none, but not where it wouldn\'t show', async () => {
  await call('create_project', { title: 'Empty' });
  await call('add_text', { page: 'empty', credits: ['Client: <A>'], paragraphs: ['One'] });
  await call('add_text', { page: 'empty', paragraphs: ['Two'] });
  assert.equal(content.readPage(draft('empty')).body, '<div class="theme-meta-text">Client: &lt;A&gt;</div>\n<p>One</p>\n<p>Two</p>\n');
  for (const bad of [{ page: 'empty', credits: ['Again'] }, { page: 'eat-drink', paragraphs: ['x'] }, { page: 'about', credits: ['x'] }, { page: 'empty' }])
    assert.ok((await call('add_text', bad)).isError, JSON.stringify(bad));
});

test('one page can go back to the live or an earlier version, leaving other changes', async () => {
  const ovo = siteFiles[`${content.PAGES}/ovo.md`];
  for (const src of content.photosOf(content.readPage(ovo).fm).map(p => p.src)) {
    const key = src.replace(/^.*\/uploads\//, 'uploads/').replace(/^(\d{4}\/)/, 'uploads/$1');
    bucket.set(key, { key, bytes: jpeg(), uploaded: new Date() });
  }
  const moved = ovo.replaceAll('https://krescentcarasso.com/wp-content/uploads/', 'https://photos.test/uploads/');
  commits.base.files[`${content.PAGES}/ovo.md`] = moved;

  await call('rename_project', { page: 'arca', title: 'Arca 2' });
  await call('rename_project', { page: 'ovo', title: 'Ovo 2' });
  assert.match((await call('restore_page', { page: 'ovo' })).content[0].text, /title changed too/);
  assert.equal(draft('ovo'), moved);
  assert.match(draft('arca'), /Arca 2/, 'the other page keeps its change');
  await call('restore_page', { page: 'projects-grid' });
  assert.equal(commits[branches['staging']].files[content.MENU], siteFiles[content.MENU]);

  // An earlier version, once something newer is live.
  const newer = 'b'.repeat(40);
  commits[newer] = { files: { ...commits.base.files, [`${content.PAGES}/ovo.md`]: moved.replace('title: Ovo', 'title: Newer') }, parents: ['a'.repeat(40)], message: 'newer' };
  commits['a'.repeat(40)] = { files: commits.base.files };
  branches = { live: newer };
  const versions = JSON.parse((await call('page_history', { page: 'ovo' })).content[0].text);
  assert.deepEqual(versions.map(v => v.version[0]), ['b', 'a']);
  assert.ok((await call('restore_page', { page: 'ovo', version: 'c'.repeat(40) })).isError, 'a version from elsewhere is refused');
  assert.ok(!(await call('restore_page', { page: 'ovo', version: 'a'.repeat(40) })).isError);
  assert.equal(draft('ovo'), moved);
});

test('the chat prepares a client gallery but can\'t open it, and reads the picks', async () => {
  const db = new DatabaseSync(':memory:');
  for (const f of ['0001_galleries', '0002_lists']) db.exec(fs.readFileSync(new URL(`../../clients/migrations/${f}.sql`, import.meta.url), 'utf8'));
  const bound = (sql, args) => ({ bind: (...a) => bound(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }) });
  env.CLIENT_DB = { prepare: sql => bound(sql, []) };

  assert.match((await call('create_client_gallery', { name: 'Arca', for: 'selects', pick_limit: 20 })).content[0].text, /still closed.*https:\/\/editor\.test\/galleries\/[0-9a-f]{32}$/);
  const [listed] = JSON.parse((await call('list_client_galleries')).content[0].text);
  assert.equal(listed.state, 'closed');
  assert.equal(listed.limit, 20);
  for (const f of ['DSCF1.jpg', 'DSCF2.jpg']) db.prepare('INSERT INTO photos (id, gallery_id, position, filename, width, height, size) VALUES (?, ?, 1, ?, 3, 2, 0)').run(f, listed.gallery, f);
  for (const [email, photo] of [['a@b.co', 'DSCF1.jpg'], ['c@d.co', 'DSCF2.jpg']]) {
    db.prepare('INSERT INTO lists (gallery_id, email, created_at) VALUES (?, ?, ?)').run(listed.gallery, email, email);
    db.prepare('INSERT INTO picks (gallery_id, photo_id, email, picked, note) VALUES (?, ?, ?, 1, ?)').run(listed.gallery, photo, email, 'crop?');
  }
  const { people } = JSON.parse((await call('client_picks', { gallery: listed.gallery })).content[0].text);
  assert.deepEqual(people.map(p => [p.email, p.picked, p.for_lightroom]), [['a@b.co', ['DSCF1.jpg'], 'DSCF1'], ['c@d.co', ['DSCF2.jpg'], 'DSCF2']]);
  assert.ok((await call('client_picks', { gallery: '0'.repeat(32) })).isError);

  assert.equal((await request(`/galleries/${listed.gallery}`, { aud: 'mcp' })).status, 403, 'a chat\'s sign-in can\'t reach the page that opens it');
  assert.equal((await request(`/galleries/${listed.gallery}`)).status, 200);
  assert.equal((await post(`/galleries/${listed.gallery}/delete`, {}, 'https://evil.test')).status, 403);
});

test('publishing puts exactly the reviewed version live', async () => {
  await call('edit_text', { page: 'about', find: 'Bay Area-based', replace_with: 'one' });
  const reviewed = branches['staging'];
  assert.match(await (await request('/review')).text(), new RegExp(`value="${reviewed}"`));
  assert.equal((await post('/publish', { sha: reviewed }, 'https://evil.test')).status, 403);

  await call('edit_text', { page: 'about', find: 'one food', replace_with: 'two food' });
  assert.equal((await post('/publish', { sha: reviewed })).status, 409, 'changed since review');
  assert.equal(branches.live, 'base');

  const latest = branches['staging'];
  assert.equal((await post('/publish', { sha: latest })).status, 200);
  assert.equal(branches.live, latest);
  assert.equal(branches['staging'], branches.live);
  assert.match(await (await request('/review')).text(), /Nothing to review/);
});

test('a staging site older than the live one is not a draft, and edits start from live', async () => {
  const about = `${content.PAGES}/about.md`;
  branches['staging'] = 'base';
  commits.newer = { parents: ['base'], files: { ...siteFiles, [about]: siteFiles[about].replace('Bay Area-based', 'newer') } };
  branches.live = 'newer';
  assert.match(await (await request('/review')).text(), /Nothing to review/);
  await call('edit_text', { page: 'about', find: 'newer', replace_with: 'newest' });
  assert.deepEqual(commits[branches['staging']].parents, ['newer']);
  assert.match(draft('about'), /newest/);
});

test('a draft that touches code can\'t be published', async () => {
  commits.sneaky = { files: { ...siteFiles, 'next/src/app/page.ts': 'evil' } };
  branches['staging'] = 'sneaky';
  assert.equal((await post('/publish', { sha: 'sneaky' })).status, 409);
  assert.equal(branches.live, 'base');
});

test('discarding leaves the live site alone', async () => {
  await call('edit_text', { page: 'about', find: 'Bay Area-based', replace_with: 'x' });
  assert.equal((await post('/discard', { sha: branches['staging'] })).status, 200);
  assert.deepEqual(branches, { live: 'base', staging: 'base' });
});

test('the review page escapes draft content', async () => {
  commits.x = { files: { ...siteFiles, [`${content.PAGES}/arca.md`]: '<script>alert(1)</script>' } };
  branches['staging'] = 'x';
  assert.doesNotMatch(await (await request('/review')).text(), /<script>alert/);
});
