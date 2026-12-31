// Krescent's pages for client galleries: add photos, set passwords, open, and see
// picks. The client's own pages are a separate Worker, in ../../clients.

import * as store from '../../clients/src/store.js';
import { EditError } from './content.js';
import { esc, page } from './pages.js';

const MAX_ORIGINAL = 100 * 1000 * 1000; // Cloudflare's limit for one upload
const MAX_COPIES = 12 * 1024 * 1024;

export const galleryUrl = (env, id) => `${env.CLIENT_URL}/g/${id}`;
export const stateOf = g => (!g.is_open ? 'closed' : store.isExpired(g) ? 'expired' : 'open');

export const peopleOf = g => (g.lists ? `${g.lists} ${g.lists === 1 ? 'person' : 'people'} picking, ${g.sent} sent` : 'no picks yet');

export async function handle(request, env, url) {
  const db = env.CLIENT_DB, bucket = env.CLIENT_PHOTOS;
  const [, id, action, photoId, part] = url.pathname.match(/^\/galleries(?:\/([0-9a-f]{32})(?:\/([a-z]+)(?:\/([0-9a-f]{16})(?:\/([a-z]+))?)?)?)?$/) ?? [];
  if (!id && url.pathname !== '/galleries') return null;
  const post = request.method === 'POST';
  if (!post && request.method !== 'GET') return null;
  const go = path => new Response(null, { status: 303, headers: { Location: path } });

  if (!id) {
    if (!post) return list(await store.listGalleries(db));
    return go(`/galleries/${await store.createGallery(db, checked(Object.fromEntries(await request.formData())))}`);
  }

  const g = await store.getGallery(db, id);
  if (!g) return null;
  const home = `/galleries/${id}`;

  if (!post) {
    if (!action) {
      const photos = await store.getPhotos(db, id, true);
      return show(g, photos, await store.getLists(db, id, photos.filter(p => p.size !== null)), await store.getDownloads(db, id), galleryUrl(env, id));
    }
    if (action !== 'photos' || part !== 'small') return null;
    const object = await bucket.get(store.photoKey(id, photoId, 'small'));
    return object && new Response(object.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
  }

  if (action === 'photos') {
    if (!photoId) return Response.json({ id: await addPhoto(request, env, g) });
    if (!(await store.getPhoto(db, id, photoId))) return null;
    if (part === 'original') {
      const size = Number(request.headers.get('Content-Length'));
      if (!size || size > MAX_ORIGINAL) throw new EditError('Photos can be up to 100 MB each.');
      const saved = await bucket.put(store.photoKey(id, photoId, 'original'), request.body);
      await store.originalArrived(db, photoId, saved.size);
      return Response.json({ ok: true });
    }
    if (part === 'remove') { await store.removePhoto(db, bucket, id, photoId); return go(home); }
    return null;
  }

  switch (action) {
    case 'settings': {
      const form = Object.fromEntries(await request.formData());
      const { name, message, pick_limit, expires_on } = checked({ ...form, kind: g.kind });
      const changes = { name, message, pick_limit, expires_on };
      // Left empty, a password stays as it is; the checkbox takes it off.
      for (const field of ['password', 'pin']) {
        const value = String(form[field] ?? '').trim();
        if (form[`no_${field}`]) changes[field] = null;
        else if (value) {
          if (value.length > 200) throw new EditError('That\'s too long.');
          changes[field] = await store.sign(g, field, value);
        }
      }
      await store.updateGallery(db, id, changes);
      return go(home);
    }
    case 'open':
      if (!(await store.getPhotos(db, id)).length) throw new EditError('Add photos before opening the gallery.');
      await store.updateGallery(db, id, { is_open: 1 });
      return go(home);
    case 'close': await store.updateGallery(db, id, { is_open: 0 }); return go(home);
    case 'delete': await store.deleteGallery(db, bucket, id); return go('/galleries');
    default: return null;
  }
}

// Settings from a form or the chat, tidied and checked.
export function checked({ name, kind, message = '', pick_limit, expires_on }) {
  const g = { name: String(name ?? '').trim(), kind, message: String(message ?? '').trim(), pick_limit: null, expires_on: expires_on || null };
  if (!g.name || g.name.length > 120) throw new EditError('Give the gallery a name, up to 120 characters.');
  if (!['selects', 'final'].includes(kind)) throw new EditError('Choose selects or final photos.');
  if (g.message.length > 2000) throw new EditError('That message is too long.');
  if (pick_limit && kind === 'selects') {
    g.pick_limit = Number(pick_limit);
    if (!Number.isInteger(g.pick_limit) || g.pick_limit < 1 || g.pick_limit > 1000) throw new EditError('The number of picks should be between 1 and 1000.');
  }
  if (g.expires_on && !(/^\d{4}-\d{2}-\d{2}$/.test(g.expires_on) && !Number.isNaN(Date.parse(g.expires_on)))) throw new EditError('Give the last day as a date, such as 2027-02-28.');
  return g;
}

async function addPhoto(request, env, g) {
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_COPIES) throw new EditError('That photo is too large.');
  const form = await request.formData();
  const copies = ['small', 'large'].map(n => form.get(n));
  const number = (n, max) => {
    const v = Number(form.get(n));
    if (!Number.isInteger(v) || v < 0 || v > max) throw new EditError('That photo couldn\'t be read.');
    return v;
  };
  const [width, height, crc] = [number('width', 1e5), number('height', 1e5), number('crc', 0xffffffff)];
  if (!width || !height || !copies.every(c => c instanceof File)) throw new EditError('That photo couldn\'t be read.');
  const [small, large] = await Promise.all(copies.map(async f => new Uint8Array(await f.arrayBuffer())));
  if (![small, large].every(b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) throw new EditError('That photo couldn\'t be read.');
  const filename = String(form.get('filename') ?? '').slice(0, 200) || 'photo.jpg';
  // A final photo isn't shown until its original arrives too.
  const id = await store.addPhoto(env.CLIENT_DB, g.id, { filename, width, height, crc, size: g.kind === 'final' ? null : 0 });
  await env.CLIENT_PHOTOS.put(store.photoKey(g.id, id, 'small'), small);
  await env.CLIENT_PHOTOS.put(store.photoKey(g.id, id, 'large'), large);
  return id;
}

// ---- Pages

const when = iso => new Date(iso).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' });
const kindName = { selects: 'Selects to pick from', final: 'Final photos to download' };

function list(galleries) {
  return page('Client galleries', `<h1>Client galleries</h1>
${galleries.length ? `<ul>${galleries.map(g => `<li><a href="/galleries/${g.id}">${esc(g.name)}</a><br><small>${kindName[g.kind]}. ${g.photos} photos${g.kind === 'selects' ? `, ${peopleOf(g)}` : ''}. ${stateOf(g)}</small></li>`).join('')}</ul>` : '<p>None yet.</p>'}
<h2>New gallery</h2>
<form class="wide" method="post" action="/galleries">
<label>Client or project<input name="name" maxlength="120" required></label>
<label>What it's for<select name="kind"><option value="selects">${kindName.selects}</option><option value="final">${kindName.final}</option></select></label>
<button class="main">Create</button></form>`);
}

function show(g, photos, lists, downloads, link) {
  const ready = photos.filter(p => p.size !== null);
  const pickedBy = p => lists.filter(l => l.photos.find(x => x.id === p.id)?.picked).map(l => l.email.split('@')[0]).join(', ');
  const base = `/galleries/${g.id}`;
  const secret = (field, label, help) => `<label>${label}<input name="${field}" maxlength="200" autocomplete="off" placeholder="${g[field] ? 'Set. Type a new one to change it' : 'None'}"></label><small>${help}</small>
${g[field] ? `<label class="check"><input type="checkbox" name="no_${field}" value="1"> Take the ${field === 'pin' ? 'PIN' : 'password'} off</label>` : ''}`;
  return page(g.name, `<p><a href="/galleries">All galleries</a></p><h1>${esc(g.name)}</h1>
<p>${kindName[g.kind]}. ${ready.length} photos. This gallery is <strong>${stateOf(g)}</strong>.</p>
${g.is_open ? `<label class="link">Link for the client<input id="link" readonly value="${esc(link)}"></label><button type="button" id="copy">Copy link</button> <a class="button" href="${esc(link)}" target="_blank" rel="noopener">See it as the client does</a>` : '<p>The client can\'t see it until you open it. Then you\'ll get the link to send.</p>'}
<form method="post" action="${base}/${g.is_open ? 'close' : 'open'}"><button class="${g.is_open ? '' : 'main'}"${g.is_open || ready.length ? '' : ' disabled'}>${g.is_open ? 'Close the gallery' : 'Open the gallery'}</button></form>

${lists.length ? `<h2>Picks</h2><p>To find someone's picks in Lightroom, copy their list, then use Library Filter, Text, Filename, Contains.</p>` : ''}${lists.map(l => {
    const picks = l.photos.filter(p => p.picked), noted = l.photos.filter(p => p.note);
    return `<h3>${esc(l.email)}</h3><p>${picks.length} of ${ready.length}, ${l.sent_at ? `sent ${when(l.sent_at)}` : 'not sent yet'}.</p>
${picks.length ? `<textarea class="names" readonly rows="3" aria-label="File names picked by ${esc(l.email)}">${esc(store.lightroomList(l.photos))}</textarea>` : ''}
${noted.length ? `<ul>${noted.map(p => `<li>${esc(p.filename)}${p.picked ? '' : ' (not picked)'}: ${esc(p.note)}</li>`).join('')}</ul>` : ''}`;
  }).join('')}
${g.kind === 'final' && downloads.length ? `<h2>Downloads</h2><ul>${downloads.map(d => `<li>${esc(d.what)}<br><small>${esc(d.email)}, ${when(d.at)}</small></li>`).join('')}</ul>` : ''}

<h2>Photos</h2>
<label class="drop" id="drop"><input type="file" id="pick" accept="image/*" multiple>Drop photos here, or choose them</label>
<p id="progress" role="status"></p><ul id="failed"></ul>
<div class="thumbs">${photos.map(p => `<figure><img src="${base}/photos/${p.id}/small" alt="" loading="lazy" width="${p.width}" height="${p.height}"><figcaption>${esc(p.filename)}${pickedBy(p) ? `<br>♥ ${esc(pickedBy(p))}` : ''}${p.size === null ? ' <strong>Didn\'t finish uploading. Remove it and add it again.</strong>' : ''}</figcaption><form method="post" action="${base}/photos/${p.id}/remove" data-ask="Remove ${esc(p.filename)}?"><button class="small">Remove</button></form></figure>`).join('')}</div>

<h2>Settings</h2>
<form class="wide" method="post" action="${base}/settings">
<label>Client or project<input name="name" maxlength="120" required value="${esc(g.name)}"></label>
<label>Message at the top<textarea name="message" rows="3" maxlength="2000">${esc(g.message)}</textarea></label>
${g.kind === 'selects' ? `<label>How many they can pick<input name="pick_limit" type="number" min="1" max="1000" value="${g.pick_limit ?? ''}" placeholder="No limit"></label>` : ''}
<label>Last day it's available<input name="expires_on" type="date" value="${esc(g.expires_on ?? '')}"></label>
${secret('password', 'Password to open it', 'Optional. Keep a note of it: it can\'t be shown again.')}
${g.kind === 'final' ? secret('pin', 'PIN to download', 'Optional. Anyone with the link can look, but only people with the PIN can download.') : ''}
<button class="main">Save settings</button></form>
<form method="post" action="${base}/delete" data-ask="Delete this gallery and all its photos? This can't be undone."><button>Delete this gallery</button></form>`,
  `const G=${JSON.stringify({ base, final: g.kind === 'final' })};${SCRIPT}`);
}

const SCRIPT = `
const $=id=>document.getElementById(id);
for(const f of document.querySelectorAll('form[data-ask]'))f.addEventListener('submit',e=>{if(!confirm(f.dataset.ask))e.preventDefault()});
$('copy')?.addEventListener('click',async()=>{await navigator.clipboard.writeText($('link').value);$('copy').textContent='Copied'});
for(const n of document.querySelectorAll('.names'))n.addEventListener('focus',()=>n.select());
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
function crc32(bytes){let c=0xffffffff;for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8);return(c^0xffffffff)>>>0}
function draw(bitmap,max,quality){
  const s=Math.min(1,max/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');
  c.width=Math.round(bitmap.width*s);c.height=Math.round(bitmap.height*s);
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bitmap,0,0,c.width,c.height);
  return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error()),'image/jpeg',quality));
}
async function post(path,body){
  const res=await fetch(G.base+path,{method:'POST',body,redirect:'error'}),reply=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(reply.error||"Didn't upload.");
  return reply;
}
async function send(file){
  if(G.final&&file.size>1e8)throw new Error('Over 100 MB.');
  let bitmap;try{bitmap=await createImageBitmap(file)}catch{throw new Error("Can't open this file. Try a JPEG.")}
  try{
    const form=new FormData();
    form.append('filename',file.name);form.append('width',bitmap.width);form.append('height',bitmap.height);
    form.append('crc',G.final?crc32(new Uint8Array(await file.arrayBuffer())):0);
    form.append('small',await draw(bitmap,800,.75),'s.jpg');form.append('large',await draw(bitmap,2400,.8),'l.jpg');
    const {id}=await post('/photos',form);
    if(G.final)await post('/photos/'+id+'/original',file);
  }finally{bitmap.close()}
}
let queue=Promise.resolve(),total=0,done=0,failed=0;
function add(files){
  // In filename order, which is the order they were shot.
  for(const file of [...files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))){
    total++;
    queue=queue.then(async()=>{
      $('progress').textContent='Uploading '+(done+1)+' of '+total+'. Keep this page open.';
      try{await send(file)}catch(e){failed++;const li=document.createElement('li');li.textContent=file.name+': '+(e.message||"Didn't upload.");$('failed').append(li)}
      done++;
      if(done===total){if(failed)$('progress').textContent=(total-failed)+' uploaded, '+failed+' not. Reload the page to see them.';else location.reload()}
    });
  }
}
addEventListener('beforeunload',e=>{if(done<total)e.preventDefault()});
$('pick').addEventListener('change',()=>{add($('pick').files);$('pick').value=''});
for(const t of ['dragover','dragleave','drop'])addEventListener(t,e=>{e.preventDefault();$('drop').classList.toggle('over',t==='dragover');if(t==='drop')add(e.dataTransfer.files)});
`;
