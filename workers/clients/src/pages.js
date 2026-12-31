// The client's page, in the look of the portfolio.

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

function page(title, body, { css = '', script = '', status = 200 } = {}) {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css?family=Lexend:200|Montserrat:300,400&display=swap" rel="stylesheet">
<style nonce="${nonce}">
*{box-sizing:border-box}
body{font:300 1rem/1.6 Montserrat,sans-serif;margin:0;background:#fff;color:#000}
a{color:inherit}
.brand{font:200 1.1rem/1.5 Lexend,sans-serif;letter-spacing:6px;text-align:center;margin:0;padding:1.5rem 1rem 0}
header{max-width:40rem;margin:0 auto;padding:3rem 1.25rem 2.5rem;text-align:center}
h1{font:200 2.25rem/1.25 Lexend,sans-serif;margin:0 0 .75rem;overflow-wrap:anywhere}
header p{margin:.25rem 0;white-space:pre-line;overflow-wrap:anywhere}
button,.button{font:inherit;color:inherit;background:none;border:1px solid #000;padding:.6rem 1.4rem;min-height:44px;cursor:pointer;text-decoration:none;display:inline-block;touch-action:manipulation}
button.main,.button.main{background:#000;color:#fff}
button:disabled{opacity:.35;cursor:default}
:focus-visible{outline:2px solid #000;outline-offset:3px}
form.ask{display:grid;gap:.9rem;max-width:20rem;margin:1.5rem auto 0;text-align:left}
form.ask label{display:grid;gap:.25rem;font-size:.9rem}
input,textarea{font:inherit;padding:.6rem .7rem;border:1px solid #767676;border-radius:0;width:100%;background:#fff;color:#000}
.error{color:#b00020;font-weight:400}
${css}
</style></head><body><p class="brand">krescent carasso</p>${body}${script && `<script nonce="${nonce}">${script}</script>`}</body></html>`, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    },
  });
}

export const unavailable = () => page('Gallery', '<header><h1>This gallery isn\'t available</h1><p>The link may have expired. Please ask Krescent for a new one.</p></header>', { status: 404 });

export const password = (g, error) => page('Gallery', `<header><h1>Enter the password</h1><p>Krescent will have sent it to you with the link.</p>
<form class="ask" method="post" action="/g/${g.id}/enter"><label>Password<input name="password" type="password" autocomplete="off" required autofocus></label>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button class="main">Open the gallery</button></form></header>`, { status: error ? 403 : 200 });

const day = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const size = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
const total = photos => photos.reduce((n, p) => n + p.size, 0);

export function gallery(g, photos, { downloader, parts, error }) {
  const base = `/g/${g.id}`;
  const selecting = g.kind === 'selects';
  const picked = photos.filter(p => p.picked).length;
  const count = `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`;

  const intro = selecting
    ? `<p>${count}. ${g.sent_at ? '' : `Tap the heart on ${g.pick_limit ? `up to ${g.pick_limit}` : 'the ones'} you'd like, then send your picks.`}</p>`
    : `<p>${count}</p>`;
  const downloads = selecting || !photos.length ? '' : downloader
    ? `<p class="all">${parts.map((part, i) => `<a class="button main" href="${base}/zip/${i + 1}">Download ${parts.length > 1 ? `part ${i + 1} of ${parts.length}` : 'all'} (${size(total(part))})</a>`).join(' ')}</p><p>Or open a photo to download just that one.</p>`
    : `<form class="ask" method="post" action="${base}/unlock"><label>Your email<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
${g.pin ? '<label>Download PIN<input name="pin" inputmode="numeric" autocomplete="off" required></label>' : ''}
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<button class="main">Continue to downloads</button></form>`;

  const items = photos.map((p, i) => `<figure id="p${p.id}" data-id="${p.id}" data-name="${esc(p.filename)}" data-note="${esc(p.note)}"${p.picked ? ' data-picked' : ''}>
<button class="open" type="button" aria-label="Open photo ${i + 1}, ${esc(p.filename)}"><img src="${base}/small/${p.id}" width="${p.width}" height="${p.height}" alt="" loading="lazy" decoding="async"></button>
${selecting ? `<button class="heart" type="button" aria-pressed="${!!p.picked}" aria-label="Pick photo ${i + 1}"${g.sent_at ? ' disabled' : ''}>${HEART}</button>` : ''}</figure>`).join('\n');

  const bar = !selecting || !photos.length ? '' : `<div class="bar" id="bar"><p role="status" id="count"></p>${g.sent_at
    ? `<form method="post" action="${base}/change"><button>Change my picks or notes</button></form>`
    : `<button type="button" id="only" aria-pressed="false">Show my picks</button><form method="post" action="${base}/send" id="send"><button class="main">Send my picks</button></form>`}</div>`;

  return page(g.name, `<header><h1>${esc(g.name)}</h1>${g.message ? `<p>${esc(g.message)}</p>` : ''}${intro}${g.expires_on ? `<p>Available until ${day(g.expires_on)}.</p>` : ''}${downloads}</header>
<main class="grid" id="grid">${items}</main>${bar}
<dialog id="view" aria-label="Photo"><img id="big" alt="">
<button type="button" class="close" id="close" aria-label="Close">×</button>
<button type="button" class="prev" id="prev" aria-label="Previous photo">‹</button><button type="button" class="next" id="next" aria-label="Next photo">›</button>
<div class="under"><span id="name"></span>${selecting
    ? `<button type="button" class="heart" id="bigheart" aria-label="Pick this photo"${g.sent_at ? ' disabled' : ''}>${HEART}</button>${g.sent_at
      ? `<span id="sentnote"></span><form method="post" action="${base}/change"><button>Change my picks or notes</button></form>`
      : '<input id="note" maxlength="1000" placeholder="Add a note for Krescent" aria-label="Note for Krescent">'}`
    : downloader ? '<a class="button" id="one">Download</a>' : ''}</div><p class="error" id="problem" role="alert"></p></dialog>
<p id="toast" class="toast" role="alert" hidden></p>`, {
    status: error ? 403 : 200,
    // Each photo's share of its row follows its shape, so a row's photos match in height.
    css: CSS + photos.map(p => `#p${p.id}{--shape:${(p.width / p.height).toFixed(4)}}`).join(''),
    script: `const G=${JSON.stringify({ base, selecting, limit: g.pick_limit, sent: !!g.sent_at, picked })};${SCRIPT}`,
  });
}

const HEART = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.3-8.5 11.3z"/></svg>';

const CSS = `
.grid{display:flex;flex-wrap:wrap;gap:6px;padding:0 6px 7rem}
.grid{--row:260px}
.grid::after{content:"";flex:1000000 1 0}
figure{margin:0;position:relative;min-width:0;flex:calc(var(--shape)*100) 1 calc(var(--shape)*var(--row))}
figure[hidden]{display:none}
.open{display:block;width:100%;padding:0;border:0;min-height:0;background:#f1f1f1}
.open img{display:block;width:100%;height:auto}
.heart{position:absolute;right:4px;bottom:4px;width:48px;height:48px;padding:0;border:0;display:grid;place-items:center}
.heart svg{fill:rgb(0 0 0/.3);stroke:#fff;stroke-width:1.5;filter:drop-shadow(0 0 2px rgb(0 0 0/.5))}
.heart[aria-pressed=true] svg{fill:#e0244a}
.heart:disabled{opacity:1}
.heart:disabled[aria-pressed=false]{visibility:hidden}
.bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #ddd;display:flex;flex-wrap:wrap;gap:.5rem .75rem;align-items:center;justify-content:center;padding:.75rem 1rem calc(.75rem + env(safe-area-inset-bottom))}
.bar p{margin:0 .5rem 0 0}
dialog{border:0;padding:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#fff}
dialog[open]{display:grid;grid-template-rows:minmax(0,1fr) auto auto}
#big{width:100%;height:100%;object-fit:contain;padding:1rem 1rem .5rem;min-height:0}
dialog>button{position:absolute;border:0;font-size:2.25rem;line-height:1;width:56px;height:56px;padding:0;background:rgb(255 255 255/.75)}
.close{top:.5rem;right:.5rem}.prev{left:0;top:calc(50% - 56px)}.next{right:0;top:calc(50% - 56px)}
.under{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;justify-content:center;padding:.5rem 1rem calc(1rem + env(safe-area-inset-bottom));font-size:.9rem}
.under .heart{position:static}.under .heart svg{stroke:#000;fill:none;filter:none}.under .heart[aria-pressed=true] svg{fill:#e0244a;stroke:#e0244a}
.under .heart:disabled[aria-pressed=false]{visibility:visible;opacity:.35}
.under input{flex:0 1 22rem}
#problem{text-align:center;margin:0 1rem}#problem:empty{display:none}
#problem:not(:empty){padding-bottom:1rem}
.toast{position:fixed;left:50%;transform:translateX(-50%);bottom:6.5rem;background:#000;color:#fff;margin:0;padding:.75rem 1.25rem;width:max-content;max-width:90vw}
@media(max-width:600px){.grid{--row:150px}h1{font-size:1.75rem}header{padding:2rem 1.25rem}.under input{flex-basis:100%;order:3;font-size:16px}.bar p{flex-basis:100%;text-align:center;margin:0}}
@media(prefers-reduced-motion:no-preference){.open img{transition:opacity .4s}}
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
  $('count').textContent=G.sent?'Your '+n+(n===1?' pick was':' picks were')+' sent. Thank you!':n+(G.limit?' of '+G.limit:'')+' picked';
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
  const on=!isPicked(f);$('problem').textContent='';
  if(on&&G.limit&&figures.filter(isPicked).length>=G.limit)return say('You can pick up to '+G.limit+'. Take one out to add another.');
  mark(f,on);
  if(!await save(f,{picked:on}))mark(f,!on);
}
function show(i){
  keepNote();
  at=(i+figures.length)%figures.length;const f=figures[at];
  $('problem').textContent='';
  $('big').src=G.base+'/large/'+f.dataset.id;$('big').alt=f.dataset.name;
  $('name').textContent=f.dataset.name;
  if($('note'))$('note').value=f.dataset.note;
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
  if(!await save(f,{note:f.dataset.note}))f.dataset.note=old;
}
figures.forEach((f,i)=>{
  f.querySelector('.open').addEventListener('click',()=>show(i));
  f.querySelector('.heart')?.addEventListener('click',()=>toggle(f));
});
$('bigheart')?.addEventListener('click',()=>toggle(figures[at]));
$('note')?.addEventListener('change',keepNote);
$('prev').addEventListener('click',()=>step(-1));$('next').addEventListener('click',()=>step(1));
$('close').addEventListener('click',()=>{keepNote();view.close()});
view.addEventListener('cancel',keepNote);
view.addEventListener('keydown',e=>{if(e.target===$('note'))return;if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});
let startX=null,startY;
$('big').addEventListener('touchstart',e=>{startX=e.touches.length===1?e.touches[0].clientX:null;startY=e.touches[0].clientY},{passive:true});
$('big').addEventListener('touchend',e=>{if(startX===null)return;const t=e.changedTouches[0],dx=t.clientX-startX;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(t.clientY-startY))step(dx<0?1:-1)});
$('only')?.addEventListener('click',e=>{
  const on=e.target.getAttribute('aria-pressed')!=='true';e.target.setAttribute('aria-pressed',on);
  e.target.textContent=on?'Show all':'Show my picks';
  figures.forEach(f=>f.hidden=on&&!isPicked(f));
});
$('send')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const n=figures.filter(isPicked).length;
  if(!confirm('Send '+n+(n===1?' pick':' picks')+' to Krescent?'))return;
  await saving;e.target.submit();
});
count();
`;
