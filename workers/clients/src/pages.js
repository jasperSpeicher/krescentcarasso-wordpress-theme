// The client's page, laid out like Krescent's Pixieset galleries.

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// The portfolio's tab icon.
const ICON = 'data:image/png;base64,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';
const BRAND = '<p class="brand">Krescent Carasso Photography</p>';

function page(title, body, { css = '', script = '', status = 200, brand = true } = {}) {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<link rel="icon" type="image/png" href="${ICON}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css?family=Lato:400|Raleway:700&display=swap" rel="stylesheet">
<style nonce="${nonce}">
*{box-sizing:border-box}
body{font:400 .95rem/1.6 Lato,sans-serif;margin:0;background:#fff;color:#1c1c1c}
a{color:inherit}
.brand{font-size:.65rem;letter-spacing:2px;text-transform:uppercase;margin:0}
body>.brand{text-align:center;padding:2.5rem 1rem 0}
header{max-width:40rem;margin:0 auto;padding:3rem 1.25rem 2.5rem;text-align:center}
h1{font:700 1.75rem/1.15 Raleway,sans-serif;letter-spacing:.05em;text-transform:uppercase;margin:0 0 .75rem;overflow-wrap:anywhere}
header p{margin:.25rem 0}
button,.button{font:400 .7rem/1.6 Lato,sans-serif;letter-spacing:.15em;text-transform:uppercase;color:inherit;background:none;border:1px solid #333;padding:.7rem 1.4rem;min-height:44px;cursor:pointer;text-decoration:none;display:inline-block;touch-action:manipulation}
button.main,.button.main{background:#333;color:#fff}
button:disabled{opacity:.35;cursor:default}
:focus-visible{outline:2px solid #000;outline-offset:3px}
form.ask{display:grid;gap:10px;max-width:22rem;margin:1.75rem auto 0;text-align:left}
form.ask button{justify-self:end;margin-top:10px}
input{font:400 1rem/1.5 Lato,sans-serif;height:50px;padding:0 16px;border:1px solid #ccc;border-radius:0;width:100%;background:#fff;color:inherit}
input:focus-visible{outline:0;border-color:#333}
input::placeholder{color:#767676}
.error{color:#b00020;font-weight:400}
${css}
</style></head><body>${brand ? BRAND : ''}${body}${script && `<script nonce="${nonce}">${script}</script>`}</body></html>`, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    },
  });
}

export const unavailable = () => page('Gallery', '<header><h1>This gallery isn\'t available</h1><p>The link may have expired. Please ask Krescent for a new one.</p></header>', { status: 404 });

export const password = (g, error) => page('Gallery', `<header><h1>Enter the password</h1><p>Krescent will have sent it to you with the link.</p>
<form class="ask" method="post" action="/g/${g.id}/enter"><input name="password" type="password" autocomplete="off" placeholder="Password" aria-label="Password" required autofocus>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button class="main">Open the gallery</button></form></header>`, { status: error ? 403 : 200 });

const day = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const size = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
const total = photos => photos.reduce((n, p) => n + p.size, 0);

export function gallery(g, photos, { downloader, parts, error, photo = '', list }) {
  const base = `/g/${g.id}`;
  const selecting = g.kind === 'selects';

  const box = (id, title, body, more = '') => `<dialog class="box" id="${id}" aria-label="${title}"${more}><h2>${title}</h2>${body}<button type="button" class="icon shut" aria-label="Close">${CLOSE}</button></dialog>`;
  // Finals: the email form, or the downloads once it's been filled in.
  const downloads = selecting || !photos.length ? '' : downloader
    ? box('get', 'Download all', `<p>${photos.length === 1 ? '1 photo' : `${photos.length} photos`}, full size. To download just one, use the arrow on that photo.</p><div class="right">${parts.map((part, i) => `<a class="button main" href="${base}/zip/${i + 1}">${parts.length > 1 ? `Part ${i + 1} of ${parts.length}` : 'Download'} (${size(total(part))})</a>`).join('')}</div>`)
    : box('get', photo ? 'Download photo' : 'Download', `<p>Please enter your email${g.pin ? ' and the download PIN provided by Krescent Carasso Photography' : ''} to download.</p>
<form class="ask" method="post" action="${base}/unlock"><input type="hidden" name="photo" id="wanted" value="${esc(photo)}"><input name="email" type="email" autocomplete="email" maxlength="254" placeholder="Your email" aria-label="Your email" required autofocus>
${g.pin ? '<input name="pin" inputmode="numeric" autocomplete="off" placeholder="Enter download PIN" aria-label="Download PIN" required>' : ''}
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button class="main">Sign in</button></form>`, error ? ' data-open' : '');
  const share = box('share', 'Share', '<div class="link"><input id="link" readonly aria-label="Link to this gallery"><button type="button" class="main" id="copy" autofocus>Copy</button></div><div class="right"><button type="button" id="more" hidden>More</button></div>');

  // Selects: whose picks these are. Asked at the first heart or note, like Pixieset.
  const join = selecting && photos.length ? box('join', 'Favorites', `<p>${list ? `These are the picks of ${esc(list.email)}. Enter another email to see or start a different list.` : 'Enter your email to save your favorites. Use the same email to come back to them later.'}</p>
<form class="ask" method="post" action="${base}/join"><input type="hidden" name="photo"><input type="hidden" name="picked"><input type="hidden" name="view"><input name="email" type="email" autocomplete="email" maxlength="254" placeholder="Your email" aria-label="Your email" required autofocus>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button class="main">Sign in</button></form>`, error ? ' data-open' : '') : '';
  const sent = !!list?.sent_at;

  const actions = !photos.length ? '' : `${!selecting
    ? `<button type="button" class="icon" id="getopen" aria-label="Download all" title="Download all">${DOWN}</button>`
    : `<div class="who"><p role="status" id="count"></p>${list ? `<button type="button" id="switch" title="Use a different email">${esc(list.email)}</button>` : ''}</div>${sent ? '' : `<button type="button" class="icon" id="only" aria-pressed="false" aria-label="Show only my picks" title="Show only my picks">${HEART}</button>`}`}<button type="button" class="icon extra" id="shareopen" aria-label="Share" title="Share">${SHARE}</button><button type="button" class="icon extra" id="play" aria-label="Slideshow" title="Slideshow">${PLAY}</button>${!list ? '' : sent
    ? `<form method="post" action="${base}/change"><button>Change my picks</button></form>`
    : `<form method="post" action="${base}/send" id="send"><button class="main">Send my picks</button></form>`}`;

  const items = photos.map((p, i) => `<figure data-id="${p.id}" data-name="${esc(p.filename)}" data-note="${esc(p.note ?? '')}"${p.picked ? ' data-picked' : ''}>
<button class="open" type="button" aria-label="Open photo ${i + 1}, ${esc(p.filename)}"><img src="${base}/small/${p.id}" width="${p.width}" height="${p.height}" alt="" loading="lazy" decoding="async"></button>
${selecting ? `<button class="icon heart" type="button" aria-pressed="${!!p.picked}" aria-label="Pick photo ${i + 1}"${sent ? ' disabled' : ''}>${HEART}</button>` : `<a class="icon heart down" href="${base}/original/${p.id}" aria-label="Download photo ${i + 1}">${DOWN}</a>`}</figure>`).join('\n');

  return page(g.name, `<section class="cover">${photos.length ? `<img src="${base}/large/${photos[0].id}" alt="">` : ''}<div>${BRAND}<div><h1>${esc(g.name)}</h1>${g.message ? `<p class="message">${esc(g.message)}</p>` : ''}${g.expires_on ? `<p>Available until ${day(g.expires_on)}</p>` : ''}${photos.length ? '<a class="button main" href="#gallery">View gallery</a>' : '<p>No photos yet</p>'}</div></div></section>
<div id="gallery"><div class="top"><div><p class="title">${esc(g.name)}</p>${BRAND}</div><div class="actions">${actions}</div></div>
<main id="grid">${items}</main></div>${downloads}${join}${share}
<dialog id="slides" aria-label="Slideshow"><img id="slide" alt=""><button type="button" id="pause">${PAUSE}Pause</button></dialog>
<dialog id="view" aria-label="Photo"><div class="tools"><button type="button" class="icon" id="close" aria-label="Back to the gallery">${BACK}</button>${selecting
    ? `<button type="button" class="icon" id="bigheart" aria-label="Pick this photo"${sent ? ' disabled' : ''}>${HEART}</button>`
    : `<a class="icon" id="one" aria-label="Download this photo">${DOWN}</a>`}</div><img id="big" alt="">
<button type="button" class="icon prev" id="prev" aria-label="Previous photo">${PREV}</button><button type="button" class="icon next" id="next" aria-label="Next photo">${NEXT}</button>
<div class="under"><span id="name"></span>${!selecting ? '' : sent
    ? `<span id="sentnote"></span><form method="post" action="${base}/change"><button>Change my picks or notes</button></form>`
    : '<form id="noteform"><input id="note" maxlength="1000" autocomplete="off" enterkeyhint="done" placeholder="Add a note for Krescent" aria-label="Note for Krescent"><button id="savenote" hidden>Save</button><span id="saved" role="status"></span></form>'}</div><p class="error" id="problem" role="alert"></p></dialog>
<p id="toast" class="toast" role="alert" hidden></p>`, {
    status: error ? 403 : 200,
    brand: false,
    css: CSS,
    script: `const G=${JSON.stringify({ base, selecting, unlocked: !!downloader, limit: g.pick_limit, sent, me: !!list })};${SCRIPT}`,
  });
}

const icon = path => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${path}"/></svg>`;
const HEART = icon('M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.3-8.5 11.3z');
const DOWN = icon('M12 3v13M6.5 10.5 12 16l5.5-5.5M4 20.5h16');
const BACK = icon('M21 12H3M10 5l-7 7 7 7');
const CLOSE = icon('M5 5l14 14M19 5 5 19');
const SHARE = icon('M14 5l7 6-7 6v-3.6C8.500 13.400 5.500 15 3.500 19 3.500 12.500 7.500 8.700 14 8.500z');
const PLAY = icon('M6 4l14 8-14 8z');
const PAUSE = icon('M8 5v14M16 5v14');
const PREV = icon('M15.5 4l-8 8 8 8');
const NEXT = icon('M8.5 4l8 8-8 8');

const CSS = `
h2{font:700 1.1rem/1.3 Raleway,sans-serif;letter-spacing:.09em;text-transform:uppercase;margin:0 0 1.25rem}
.icon{border:0;padding:0;width:44px;height:44px;display:grid;place-items:center;flex:none}
.icon svg{fill:none;stroke:#555;stroke-width:1.3}
.icon:hover svg{stroke:#000}
.icon[aria-pressed=true] svg{fill:#1c1c1c;stroke:#1c1c1c}
.icon:disabled{opacity:1}
.cover{min-height:100vh;min-height:100svh;display:grid;grid-template-columns:1fr 1fr;padding:40px;background:linear-gradient(90deg,#f4f4f4 40%,#fff 40%)}
.cover>img{width:100%;height:calc(100vh - 80px);height:calc(100svh - 80px);object-fit:cover}
.cover>div{grid-column:2;display:flex;flex-direction:column;justify-content:space-between;gap:2rem;padding:20px 0 20px clamp(2rem,6vw,100px)}
.cover h1{font-size:clamp(1.75rem,3.1vw,3.25rem);line-height:1.1;margin-bottom:1.5rem}
.cover p:not(.brand){margin:0 0 1.5rem;max-width:34rem;white-space:pre-line;overflow-wrap:anywhere}
.top{position:sticky;top:0;z-index:1;background:#fff;display:flex;flex-wrap:wrap;gap:.25rem 1.5rem;align-items:center;justify-content:space-between;min-height:78px;padding:.75rem 24px}
.top p{margin:0}.top .brand{font-size:.6rem;color:#666}
.top>div:first-child{min-width:0}
.who{text-align:right}#switch{border:0;padding:0;min-height:0;font-size:.7rem;letter-spacing:0;text-transform:none;color:#666;text-decoration:underline;text-underline-offset:2px;max-width:16rem;overflow:hidden;text-overflow:ellipsis}
.title{font:700 1rem/1.3 Raleway,sans-serif;letter-spacing:.09em;text-transform:uppercase;overflow-wrap:anywhere}
.actions{display:flex;flex-wrap:wrap;gap:.25rem .75rem;align-items:center}
#gallery{min-height:100vh}
main{position:relative;margin:0 20px 4rem}
figure{margin:0;position:absolute}
figure[hidden]{display:none}
.open{display:block;width:100%;padding:0;border:0;min-height:0;background:#f4f4f4}
.open img{display:block;width:100%;height:auto;opacity:0}.open img.in{opacity:1}
.heart{position:absolute;right:2px;bottom:2px}
.heart svg,.heart:hover svg{stroke:#fff;filter:drop-shadow(0 0 2px rgb(0 0 0/.6))}
.heart[aria-pressed=true] svg{fill:#fff;stroke:#fff}
.heart:disabled[aria-pressed=false]{visibility:hidden}
@media(hover:hover){
.open::after{content:"";position:absolute;inset:auto 0 0;height:80px;background:linear-gradient(transparent,rgb(0 0 0/.45));opacity:0;pointer-events:none}
.heart[aria-pressed=false],.down{opacity:0}
figure:hover .open::after,figure:hover .heart,.heart:focus-visible{opacity:1}
}
dialog{border:0;padding:0;background:#fff;color:inherit}
#view{margin:0;width:100vw;height:100dvh;max-width:none;max-height:none}
#view[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto auto}
.tools{display:flex;justify-content:space-between;padding:8px 16px}
#big{color:transparent;width:100%;height:100%;object-fit:contain;padding:0 72px;min-height:0}
.prev,.next{position:absolute;top:calc(50% - 22px)}.prev{left:12px}.next{right:12px}
.under{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;align-items:center;justify-content:center;padding:.75rem 1rem calc(1rem + env(safe-area-inset-bottom));font-size:.85rem;color:#555}
#noteform{flex:0 1 30rem;display:grid;grid-template-columns:1fr 5.5rem;gap:10px;align-items:center}
#savenote{padding:.7rem 0;height:50px;background:#333;color:#fff}#savenote[hidden]{display:none}#savenote:not([hidden])+#saved{display:none}
#problem{text-align:center;margin:0 1rem;padding-bottom:1rem}#problem:empty{display:none}
.box{width:min(450px,calc(100vw - 2rem));padding:40px}
.box p{margin:0;font-size:.9rem;line-height:1.75}
.box form.ask{max-width:none}.box .error{font-size:.85rem}
.box .shut{position:fixed;top:8px;right:8px}.box .shut svg,.box .shut:hover svg{stroke:#fff}
.right{display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;margin-top:1.75rem}
.right:not(:has(>:not([hidden]))),.right [hidden]{display:none}
.link{display:flex}.link input{border-color:#333;font-size:.8rem;text-overflow:ellipsis}.link button{height:50px;flex:none}
#slides{margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#000}
#slide{display:block;width:100%;height:100%;object-fit:contain}
#pause{position:absolute;top:0;right:0;border:0;background:#000;color:#fff;display:flex;align-items:center;gap:.5rem}#pause svg{width:16px;stroke:currentColor;stroke-width:4}
::backdrop{background:rgb(0 0 0/.5)}
.toast{position:fixed;z-index:2;left:50%;transform:translateX(-50%);bottom:2rem;background:#1c1c1c;color:#fff;margin:0;padding:.75rem 1.25rem;width:max-content;max-width:90vw}
@media(max-width:700px){
.actions:has(.who){width:100%;flex-wrap:nowrap}.who{text-align:left;margin-right:auto;min-width:0}#switch{max-width:100%;white-space:nowrap}#send,.actions form{flex:none}.actions form button{padding:.7rem 1rem}
.extra{display:none}
.box{padding:28px}
.cover{grid-template-columns:1fr;grid-template-rows:auto 1fr;padding:20px;background:linear-gradient(#f4f4f4 45%,#fff 45%)}
.cover>img{height:62vh;height:62svh}
.cover>div{grid-column:1;padding:1.75rem 0 .5rem}
.top{padding:.75rem 12px}main{margin:0 6px 3rem}
#big{padding:0}.prev,.next{display:none}
#noteform{flex-basis:100%}
}
@media(prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}.heart,.open::after{transition:opacity .2s}.open img{transition:opacity .4s}}
`;

const SCRIPT = `
const $=id=>document.getElementById(id),figures=[...document.querySelectorAll('figure')],view=$('view');
let at=0,saving=Promise.resolve(),toastTimer;
const isPicked=f=>'picked' in f.dataset;
function toast(text){const t=$('toast');t.textContent=text;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,5000)}
function say(text){if(view.open)$('problem').textContent=text;else toast(text)}
function count(){
  if(!$('count'))return;
  const n=figures.filter(isPicked).length;
  if(!G.me){$('count').textContent=G.limit?'Pick up to '+G.limit:'';return}
  $('count').textContent=G.sent?n+(n===1?' pick':' picks')+' sent':n+(G.limit?' of '+G.limit:'')+' picked';
  const send=document.querySelector('#send button');if(send)send.disabled=!n;
}
// One at a time and in order, so the last tap is the one that counts.
function save(f,change){
  return saving=saving.then(async()=>{
    try{
      const res=await fetch(G.base+'/pick',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({photo:f.dataset.id,...change})});
      if(res.ok)return true;
      say((await res.json().catch(()=>({}))).error||"That wasn't saved. Reload the page and try again.");
    }catch{say("That wasn't saved. Check your connection and try again.")}
    return false;
  });
}
function mark(f,on){
  if(on)f.dataset.picked='';else delete f.dataset.picked;
  f.querySelector('.heart').setAttribute('aria-pressed',on);
  if(view.open&&figures[at]===f)$('bigheart').setAttribute('aria-pressed',on);
  count();
}
async function toggle(f){
  if(!G.me)return askWho(f,true);
  const on=!isPicked(f);$('problem').textContent='';
  if(on&&G.limit&&figures.filter(isPicked).length>=G.limit)return say('You can pick up to '+G.limit+'. Take one out to add another.');
  mark(f,on);
  if(!await save(f,{picked:on}))mark(f,!on);
}
// The heart or note that was tapped is picked up again after they give their email.
function askWho(f,picked){
  const form=$('join').querySelector('form');
  form.photo.value=f?f.dataset.id:'';form.picked.value=picked?1:'';form.view.value=view.open?1:'';
  $('join').showModal();
}
function show(i){
  keepNote();
  at=(i+figures.length)%figures.length;const f=figures[at];
  $('problem').textContent='';
  $('big').src=G.base+'/large/'+f.dataset.id;$('big').alt=f.dataset.name;
  $('name').textContent=f.dataset.name;
  if($('note')){$('note').value=f.dataset.note;$('saved').textContent='';unsaved()}
  if($('sentnote'))$('sentnote').textContent=f.dataset.note&&'Your note: '+f.dataset.note;
  $('bigheart')?.setAttribute('aria-pressed',isPicked(f));
  if($('one'))$('one').href=G.base+'/original/'+f.dataset.id;
  if(!view.open)view.showModal();
}
function step(by){let i=at;do i=(i+by+figures.length)%figures.length;while(figures[i].hidden&&i!==at);show(i)}
async function keepNote(){
  const f=figures[at],note=$('note');
  if(!view.open||!note||G.sent||note.value.trim()===f.dataset.note)return;
  const old=f.dataset.note;f.dataset.note=note.value.trim();
  const ok=await save(f,{note:f.dataset.note});
  if(!ok)f.dataset.note=old;
  if(figures[at]===f){unsaved();$('saved').textContent=ok?'Saved':''}
}
// Notes also save when the client moves on without pressing Save.
function unsaved(){$('savenote').hidden=$('note').value.trim()===figures[at].dataset.note}
// Each photo goes in the shortest column so far, uncropped.
function layout(){
  const grid=$('grid'),gap=6,n=Math.max(2,Math.round(grid.clientWidth/340)),w=(grid.clientWidth-gap*(n-1))/n,ends=Array(n).fill(0);
  for(const f of figures){
    if(f.hidden)continue;
    const img=f.querySelector('img'),low=Math.min(...ends),c=ends.findIndex(y=>y<low+1);
    f.style.width=w+'px';f.style.left=c*(w+gap)+'px';f.style.top=ends[c]+'px';
    ends[c]+=w*img.getAttribute('height')/img.getAttribute('width')+gap;
  }
  grid.style.height=Math.max(...ends)+'px';
}
layout();addEventListener('resize',layout);
const get=$('get'),wanted=$('wanted');
if(location.hash||document.querySelector('.box[data-open]'))$('gallery').scrollIntoView({behavior:'instant'});
document.querySelectorAll('.box').forEach(box=>{
  box.querySelector('.shut').addEventListener('click',()=>box.close());
  box.addEventListener('click',e=>{if(e.target===box&&e.detail){const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()}});
});
function ask(photo){if(wanted){wanted.value=photo;get.querySelector('h2').textContent=photo?'Download photo':'Download'}get.showModal()}
$('getopen')?.addEventListener('click',()=>ask(''));
// Before the email form is filled in, a photo's arrow opens it; the photo downloads right after.
if(wanted)figures.forEach(f=>f.querySelector('.down').addEventListener('click',e=>{e.preventDefault();ask(f.dataset.id)}));
$('one')?.addEventListener('click',e=>{if(!G.unlocked){e.preventDefault();ask(figures[at].dataset.id)}});
document.querySelector('.box[data-open]')?.showModal();
if(get&&!get.open&&location.hash==='#get')get.showModal();
$('switch')?.addEventListener('click',()=>askWho());
if(G.selecting&&!G.me)$('note').addEventListener('focus',()=>{$('note').blur();askWho(figures[at])});
const back=G.selecting&&/^#(photo|view)-(\\w+)$/.exec(location.hash),returned=back?figures.findIndex(f=>f.dataset.id===back[2]):-1;
if(returned>=0){
  history.replaceState(null,'','#gallery');figures[returned].scrollIntoView({block:'center',behavior:'instant'});
  if($('gallery').getBoundingClientRect().top>0)$('gallery').scrollIntoView({behavior:'instant'});
  if(back[1]==='view'){show(returned);if(!isPicked(figures[returned]))$('note')?.focus()}
}
const asked=G.unlocked&&figures.find(f=>location.hash==='#photo-'+f.dataset.id);
if(asked){history.replaceState(null,'','#gallery');toast('Downloading '+asked.dataset.name);location.href=asked.querySelector('.down').href}
const link=location.origin+G.base;
$('link').value=link;
$('shareopen')?.addEventListener('click',()=>{$('copy').textContent='Copy';$('share').showModal()});
$('copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(link);$('copy').textContent='Copied'}catch{$('link').select()}
});
$('more').hidden=!navigator.share;
$('more').addEventListener('click',()=>navigator.share({title:document.title,url:link}).catch(()=>{}));
let slideTimer;
async function slide(i){
  const f=figures[i%figures.length],img=new Image;img.src=G.base+'/large/'+f.dataset.id;
  await img.decode().catch(()=>{});
  if(!$('slides').open)return;
  at=i%figures.length;$('slide').src=img.src;slideTimer=setTimeout(()=>slide(at+1),4000);
}
$('play')?.addEventListener('click',()=>{$('slides').showModal();slide(0)});
$('pause').addEventListener('click',()=>{$('slides').close();show(at)});
$('slides').addEventListener('close',()=>{clearTimeout(slideTimer);$('slide').removeAttribute('src')});
figures.forEach((f,i)=>{
  const img=f.querySelector('img'),fade=()=>img.classList.add('in');
  if(img.complete)fade();else{img.addEventListener('load',fade);img.addEventListener('error',fade)}
  f.querySelector('.open').addEventListener('click',()=>show(i));
  if(G.selecting)f.querySelector('.heart').addEventListener('click',()=>toggle(f));
});
$('bigheart')?.addEventListener('click',()=>toggle(figures[at]));
$('note')?.addEventListener('change',keepNote);
$('note')?.addEventListener('input',()=>{$('saved').textContent='';unsaved()});
$('noteform')?.addEventListener('submit',e=>{e.preventDefault();$('problem').textContent='';keepNote();$('note').blur()});
$('prev').addEventListener('click',()=>step(-1));$('next').addEventListener('click',()=>step(1));
$('close').addEventListener('click',()=>{keepNote();view.close()});
view.addEventListener('cancel',keepNote);
view.addEventListener('keydown',e=>{if(e.target===$('note'))return;if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});
let startX=null,startY;
$('big').addEventListener('touchstart',e=>{startX=e.touches.length===1?e.touches[0].clientX:null;startY=e.touches[0].clientY},{passive:true});
$('big').addEventListener('touchend',e=>{if(startX===null)return;const t=e.changedTouches[0],dx=t.clientX-startX;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(t.clientY-startY))step(dx<0?1:-1)});
$('only')?.addEventListener('click',e=>{
  if(!G.me)return askWho();
  const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);
  figures.forEach(f=>f.hidden=on&&!isPicked(f));layout();
});
$('send')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const n=figures.filter(isPicked).length;
  if(!confirm('Send '+n+(n===1?' pick':' picks')+' to Krescent?'))return;
  await saving;e.target.submit();
});
count();
`;
