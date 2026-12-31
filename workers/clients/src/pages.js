// The client's page, styled like Krescent's portfolio (next/src/app: menu, page, lightbox, contact-form).

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// The portfolio's tab icon.
const ICON = 'data:image/png;base64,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';
const BRAND = '<p class="brand">krescent carasso</p>';

function page(title, body, { css = '', script = '', status = 200 } = {}) {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<link rel="icon" type="image/png" href="${ICON}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css?family=Lexend:200|Montserrat:300,200,100&display=swap" rel="stylesheet">
<style nonce="${nonce}">
*{box-sizing:border-box}
body{font:300 1rem/1.5 Montserrat,sans-serif;margin:0;background:#fff;color:#000}
a{color:inherit}
img{color:transparent}
.brand{font:200 3rem/1.5 Lexend,sans-serif;letter-spacing:13px;text-align:center;margin:0;padding:15px 1rem 20px}
header{max-width:40rem;margin:0 auto;padding:2rem 1.25rem;text-align:center}
h1{font-weight:200;font-size:2rem;line-height:1.3;margin:0 0 1rem;overflow-wrap:anywhere}
header p{margin:.25rem 0}
button,.button{font:inherit;text-transform:lowercase;color:inherit;background:none;border:1px solid currentColor;padding:.5rem 1.5rem;min-height:44px;cursor:pointer;text-decoration:none;display:inline-block;touch-action:manipulation}
button:disabled{opacity:.5;cursor:default}
:focus-visible{outline:1px solid #646464;outline-offset:3px}
form.ask{display:grid;gap:.75rem;margin:1.5rem auto 0;max-width:22rem;text-align:left}
form.ask button{justify-self:start;margin-top:.5rem}
label{display:grid;gap:.25rem;font-size:.9rem}
input{font:inherit;font-size:1rem;padding:.5rem;min-height:44px;border:1px solid #ccc;border-radius:0;width:100%;background:transparent;color:inherit}
.error{color:#b00020}
@media(max-width:768px){.brand{font-size:1.5rem;letter-spacing:8px}}
@media(prefers-reduced-motion:no-preference){html{animation:page-in 1s ease}@keyframes page-in{from{opacity:.25}}}
${css}
</style></head><body>${BRAND}${body}${script && `<script nonce="${nonce}">${script}</script>`}</body></html>`, {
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
<form class="ask" method="post" action="/g/${g.id}/enter"><label>Password<input name="password" type="password" autocomplete="off" required autofocus></label>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button>Open the gallery</button></form></header>`, { status: error ? 403 : 200 });

const day = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const size = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
const total = photos => photos.reduce((n, p) => n + p.size, 0);

export function gallery(g, photos, { downloader, parts, error, photo = '', list }) {
  const base = `/g/${g.id}`;
  const selecting = g.kind === 'selects';

  const box = (id, title, body, more = '') => `<dialog class="box" id="${id}" aria-label="${title}"${more}><h2>${title}</h2>${body}<button type="button" class="shut" aria-label="Close">&#x2715;</button></dialog>`;
  // Finals: the email form, or the downloads once it's been filled in.
  const downloads = selecting || !photos.length ? '' : downloader
    ? box('get', 'Download all', `<p>${photos.length === 1 ? '1 photo' : `${photos.length} photos`}, full size. Each photo also has an arrow to download it alone.</p><div class="right">${parts.map((part, i) => `<a class="button" href="${base}/zip/${i + 1}">${parts.length > 1 ? `Part ${i + 1} of ${parts.length}` : 'Download'} (${size(total(part))})</a>`).join('')}</div>`)
    : box('get', photo ? 'Download photo' : 'Download all', `<p>${g.pin ? 'Krescent will have sent you a PIN along with the link.' : 'Krescent will see who has downloaded the photos.'}</p>
<form class="ask" method="post" action="${base}/unlock"><input type="hidden" name="photo" id="wanted" value="${esc(photo)}"><label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required autofocus></label>
${g.pin ? '<label>PIN<input name="pin" inputmode="numeric" autocomplete="off" required></label>' : ''}
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button>Download</button></form>`, error ? ' data-open' : '');
  const share = box('share', 'Share', '<div class="link"><input id="link" readonly aria-label="Link to this gallery"><button type="button" id="copy" autofocus>Copy</button></div><div class="right"><button type="button" id="more" hidden>More</button></div>');

  // Selects: whose picks these are. Asked at the first heart or note.
  const join = selecting && photos.length ? box('join', 'Your picks', `<p>${list ? `These are the picks of ${esc(list.email)}. Enter another email to see or start a different list.` : 'Your picks and notes are kept under your email, so you can leave and come back to them.'}</p>
<form class="ask" method="post" action="${base}/join"><input type="hidden" name="photo"><input type="hidden" name="picked"><input type="hidden" name="view"><label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required autofocus></label>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button>Continue</button></form>`, error ? ' data-open' : '') : '';
  const sent = !!list?.sent_at;

  const actions = !photos.length ? '' : `${!selecting
    ? '<button type="button" class="text" id="getopen">Download all</button>'
    : `<span class="who"><span role="status" id="count"></span>${list ? `<button type="button" class="text" id="switch" title="Use a different email">${esc(list.email)}</button>` : ''}</span>${sent ? '' : '<button type="button" class="text" id="only" aria-pressed="false">Only my picks</button>'}`}<button type="button" class="text extra" id="play">Slideshow</button><button type="button" class="text extra" id="shareopen">Share</button>${!list ? '' : sent
    ? `<form method="post" action="${base}/change"><button>Change my picks</button></form>`
    : `<form method="post" action="${base}/send" id="send"><button>Send my picks</button></form>`}`;

  const items = photos.map((p, i) => `<figure data-id="${p.id}" data-name="${esc(p.filename)}" data-note="${esc(p.note ?? '')}"${p.picked ? ' data-picked' : ''}>
<button class="open" type="button" aria-label="Open photo ${i + 1}, ${esc(p.filename)}"><img src="${base}/small/${p.id}" width="${p.width}" height="${p.height}" alt="" loading="lazy" decoding="async"></button>
${selecting ? `<button class="icon heart" type="button" aria-pressed="${!!p.picked}" aria-label="Pick photo ${i + 1}"${sent ? ' disabled' : ''}>${HEART}</button>` : `<a class="icon heart down" href="${base}/original/${p.id}" aria-label="Download photo ${i + 1}">${DOWN}</a>`}</figure>`).join('\n');

  return page(g.name, `${photos.length ? `<section class="hero"><img src="${base}/large/${photos[0].id}" alt=""><h1>${esc(g.name)}</h1></section>` : `<header><h1>${esc(g.name)}</h1><p>No photos yet</p></header>`}
${g.message || g.expires_on ? `<div class="intro">${g.message ? `<p>${esc(g.message)}</p>` : ''}${g.expires_on ? `<p>Available until ${day(g.expires_on)}</p>` : ''}</div>` : ''}
<div id="gallery"><div class="top">${actions}</div>
<main id="grid">${items}</main></div>${downloads}${join}${share}
<dialog id="slides" aria-label="Slideshow"><img id="slide" alt=""><button type="button" class="text" id="pause">Pause</button></dialog>
<dialog id="view" aria-label="Photo"><img id="big" alt="">
<button type="button" class="icon prev" id="prev" aria-label="Previous photo">${PREV}</button><button type="button" class="icon next" id="next" aria-label="Next photo">${NEXT}</button>
<div class="under">${selecting
    ? `<button type="button" class="icon" id="bigheart" aria-label="Pick this photo"${sent ? ' disabled' : ''}>${HEART}</button>`
    : `<a class="icon" id="one" aria-label="Download this photo">${DOWN}</a>`}<span id="name"></span>${!selecting ? '' : sent
    ? `<span id="sentnote"></span><form method="post" action="${base}/change"><button>Change my picks or notes</button></form>`
    : '<form id="noteform"><input id="note" maxlength="1000" autocomplete="off" enterkeyhint="done" placeholder="Add a note for Krescent" aria-label="Note for Krescent"><button id="savenote" hidden>Save</button><span id="saved" role="status"></span></form>'}</div><p class="error" id="problem" role="alert"></p><button type="button" class="shut" id="close" aria-label="Back to the gallery">&#x2715;</button></dialog>
<p id="toast" class="toast" role="alert" hidden></p>`, {
    status: error ? 403 : 200,
    css: CSS,
    script: `const G=${JSON.stringify({ base, selecting, unlocked: !!downloader, limit: g.pick_limit, sent, me: !!list })};${SCRIPT}`,
  });
}

const icon = path => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${path}"/></svg>`;
const HEART = icon('M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.3-8.5 11.3z');
const DOWN = icon('M12 3v13M6.5 10.5 12 16l5.5-5.5M4 20.5h16');
// The portfolio's own arrows.
const arrow = points => `<svg viewBox="0 0 50 95" aria-hidden="true"><polyline points="${points}"/></svg>`;
const PREV = arrow('48.5 1.3 2.4 47.4 48.8 94');
const NEXT = arrow('1.5 1.3 47.6 47.4 1.2 94');

const CSS = `
h2{font-weight:200;font-size:1.5rem;line-height:1.3;margin:0 0 1rem;text-transform:lowercase}
.text{border:0;padding:.5rem 0}
.text:hover{text-decoration:underline;text-underline-offset:4px}
.icon{border:0;padding:0;width:44px;height:44px;display:grid;place-items:center;flex:none}
.icon svg{fill:none;stroke:#646464;stroke-width:1.3}
.icon:hover svg{stroke:#000}
.icon[aria-pressed=true] svg{fill:#000;stroke:#000}
.icon:disabled{opacity:1}
.shut{position:fixed;top:12px;right:16px;border:0;padding:0;width:48px;height:48px;font-size:32px;line-height:1;color:#666}.shut:hover{color:#000}
.hero{position:relative;height:75vh;height:75svh;background:#777;overflow:hidden}
.hero img{display:block;width:100%;height:100%;object-fit:cover}
.hero::after{content:"";position:absolute;inset:0;background:rgb(0 0 0/.6)}
.hero h1{position:absolute;z-index:1;inset:50% 0 auto;transform:translateY(-50%);margin:0;padding:0 1rem;text-align:center;font-weight:100;font-size:4rem;color:#fff}
.intro{max-width:1000px;margin:0 auto;padding:30px 1rem 15px;font-size:1.25rem;line-height:1.43;color:#333;text-align:center;white-space:pre-line;overflow-wrap:anywhere}
.intro p{margin:0 0 .75rem}
.top{position:sticky;top:0;z-index:1;background:#fff;display:flex;flex-wrap:wrap;gap:0 2rem;align-items:center;justify-content:center;padding:12px 20px}
.top:empty{display:none}
.who{display:flex;flex-wrap:wrap;gap:0 .75rem;align-items:center;min-width:0}
#switch{text-transform:none;color:#646464;max-width:18rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#gallery{min-height:100vh}
main{position:relative;margin:0 20px 4rem}
figure{margin:0;position:absolute}
figure[hidden]{display:none}
.open{display:block;width:100%;padding:0;border:0;min-height:0;background:#f4f4f4}
.open img{display:block;width:100%;height:auto;opacity:0}.open img.in{opacity:1}
.heart{position:absolute;right:2px;bottom:2px}
.heart svg,.heart:hover svg{stroke:#fff;filter:drop-shadow(0 0 2px rgb(0 0 0/.7))}
.heart[aria-pressed=true] svg{fill:#fff;stroke:#fff}
.heart:disabled[aria-pressed=false]{visibility:hidden}
@media(hover:hover){.heart[aria-pressed=false],.down{opacity:0}figure:hover .heart,.heart:focus-visible{opacity:1}}
dialog{border:0;padding:0;background:#fff;color:inherit}
#view,#slides{margin:0;width:100vw;height:100dvh;max-width:none;max-height:none}
#view[open],#slides[open]{display:grid;grid-template-rows:minmax(0,1fr) auto auto}
#big,#slide{width:100%;height:100%;object-fit:contain;padding:64px 120px 0;min-height:0}
.prev,.next{position:absolute;top:calc(50% - 36px);width:50px;height:95px}.prev{left:35px}.next{right:35px}
.prev svg,.next svg{width:36px;stroke-width:3}
.under{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;align-items:center;justify-content:center;padding:.75rem 1rem calc(1rem + env(safe-area-inset-bottom));font-size:.9rem}
#noteform{flex:0 1 30rem;display:grid;grid-template-columns:1fr 5.5rem;gap:.75rem;align-items:center}
#savenote{padding:.5rem 0}#savenote[hidden]{display:none}#savenote:not([hidden])+#saved{display:none}
#problem{text-align:center;margin:0 1rem;padding-bottom:1rem}#problem:empty{display:none}
#pause{justify-self:center;margin:.5rem}
.box{width:min(26rem,calc(100vw - 2rem));background:none}
.box p{margin:0}.box form.ask{max-width:none}
.right{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1.5rem}
.right:not(:has(>:not([hidden]))),.right [hidden]{display:none}
.link{display:flex;gap:.75rem}.link input{text-overflow:ellipsis}.link button{flex:none}
::backdrop{background:#fff}
.toast{position:fixed;z-index:2;left:50%;transform:translateX(-50%);bottom:2rem;background:#000;color:#fff;margin:0;padding:.75rem 1.25rem;width:max-content;max-width:90vw}
@media(max-width:768px){
.hero{height:60vh;height:60svh}.hero h1{font-size:1.75rem}
.intro{font-size:1rem;padding-top:1rem}
.top{font-size:.9rem;gap:0 1.25rem;padding:6px 12px}
.who{flex-basis:100%;flex-wrap:nowrap;justify-content:center}#count{flex:none}
.extra{display:none}
main{margin:0 6px 3rem}
#big,#slide{padding:64px 0 0}.prev,.next{display:none}
#noteform{flex-basis:100%}
}
@media(prefers-reduced-motion:no-preference){
html{scroll-behavior:smooth}.heart{transition:opacity .4s}.open img{transition:opacity .8s}
.hero::after,.hero h1{animation:clear 2s ease 2s both}@keyframes clear{to{opacity:0}}
}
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
// Rows of one height that fill the width, uncropped, as on the portfolio.
function layout(){
  const grid=$('grid'),gap=6,width=grid.clientWidth,most=width<700?280:340;let row=[],ratios=0,top=0;
  const place=h=>{let left=0;for(const [f,ratio] of row){f.style.width=h*ratio+'px';f.style.left=left+'px';f.style.top=top+'px';left+=h*ratio+gap}top+=h+gap;row=[];ratios=0};
  for(const f of figures){
    if(f.hidden)continue;
    const img=f.querySelector('img'),ratio=img.getAttribute('width')/img.getAttribute('height');
    row.push([f,ratio]);ratios+=ratio;
    const h=(width-gap*(row.length-1))/ratios;
    if(h<=most)place(h);
  }
  if(row.length)place(most);
  grid.style.height=top+'px';
}
layout();addEventListener('resize',layout);
const get=$('get'),wanted=$('wanted');
if(location.hash||document.querySelector('.box[data-open]'))$('gallery').scrollIntoView({behavior:'instant'});
document.querySelectorAll('.box').forEach(box=>{
  box.querySelector('.shut').addEventListener('click',()=>box.close());
  box.addEventListener('click',e=>{if(e.target===box&&e.detail){const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()}});
});
function ask(photo){if(wanted){wanted.value=photo;get.querySelector('h2').textContent=photo?'Download photo':'Download all'}get.showModal()}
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
  const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);b.textContent=on?'All photos':'Only my picks';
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
