// Krescent's pages for dropping photos and publishing. Client galleries are in galleries.js.

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function page(title, body, script = '', status = 200) {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style nonce="${nonce}">
:root{color-scheme:light dark}
body{font:17px/1.5 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:2.5rem 1.25rem}
h1{font-size:1.6rem;font-weight:500;margin:0 0 .5rem}
a{color:inherit}
label.drop{display:block;border:1.5px dashed GrayText;border-radius:10px;padding:3.5rem 1rem;text-align:center;cursor:pointer;margin:1.5rem 0}
label.drop.over,label.drop:focus-within{border-color:Highlight;outline:2px solid Highlight}
input[type=file]{position:absolute;opacity:0;width:1px;height:1px}
ul{padding:0;list-style:none}li{padding:.5rem 0;border-bottom:1px solid color-mix(in srgb,currentColor 15%,transparent)}
.photos li{display:flex;gap:1rem;align-items:center}.photos img{width:72px;height:54px;object-fit:cover;border-radius:4px}
form{display:inline-block;margin:1.5rem .75rem 0 0}
button,.button{font:inherit;padding:.6rem 1.2rem;border-radius:8px;border:1px solid currentColor;background:none;color:inherit;cursor:pointer;text-decoration:none;display:inline-block}
button.main{background:CanvasText;color:Canvas}
form.wide{display:grid;gap:.9rem;margin-right:0}form.wide label,.link{display:grid;gap:.25rem}form.wide .check{display:flex;gap:.5rem;align-items:center}
input:not([type=checkbox],[type=file]),textarea,select{font:inherit;color:inherit;background:Field;padding:.5rem .6rem;border:1px solid GrayText;border-radius:8px;width:100%;box-sizing:border-box}
h2{font-size:1.2rem;font-weight:500;margin:2.5rem 0 .5rem}h3{font-size:1rem;margin:1rem 0 0}#copy{margin:.75rem .5rem .5rem 0}
.thumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr));gap:1rem}.thumbs figure{margin:0}.thumbs img{width:100%;height:7rem;object-fit:contain;background:color-mix(in srgb,currentColor 8%,transparent)}
.thumbs figcaption{font-size:.8rem;overflow-wrap:anywhere}.thumbs form{margin:.25rem 0 0}button.small{font-size:.8rem;padding:.25rem .6rem}button:disabled{opacity:.4;cursor:default}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.8rem}
</style></head><body>${body}${script && `<script nonce="${nonce}">${script}</script>`}</body></html>`, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src 'self' blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    },
  });
}

export const message = (title, text, status, back = '/review') =>
  page(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="${back}">Back</a></p>`, '', status);

export function review({ sha, files, previewUrl }) {
  if (!sha) return page('Review', '<h1>Nothing to review</h1><p>There are no changes waiting. Ask in the chat for a change and it will show up here.</p>');
  const name = path => (path.endsWith('/menu.yml') ? 'Menu' : path.split('/').pop().replace(/\.md$/, ''));
  return page('Review', `<h1>Review your changes</h1>
<p>Look at staging first. It takes about two minutes to catch up after a change.</p>
<p><a class="button" href="${esc(previewUrl)}" target="_blank" rel="noopener">Open staging</a></p>
<ul>${files.map(f => `<li>${esc(name(f.path))}${f.status === 'added' ? ' (new)' : ''}<details><summary>Exact changes</summary><pre>${esc(f.patch)}</pre></details></li>`).join('')}</ul>
<form method="post" action="/publish"><input type="hidden" name="sha" value="${esc(sha)}"><button class="main">Publish to the live site</button></form>
<form method="post" action="/discard" id="discard"><input type="hidden" name="sha" value="${esc(sha)}"><button>Discard changes</button></form>`,
  `document.getElementById('discard').addEventListener('submit',e=>{if(!confirm('Throw away these changes?'))e.preventDefault()})`);
}

export const photos = () => page('Add photos', `<h1>Add photos</h1>
<p>Drop photos here, then go back to the chat and say where they should go.</p>
<label class="drop" id="drop"><input type="file" id="pick" accept="image/*" multiple>Drop photos here, or choose them</label>
<ul class="photos" id="list" aria-live="polite"></ul>`, `
const list=document.getElementById('list'),drop=document.getElementById('drop'),pick=document.getElementById('pick');
let queue=Promise.resolve();
// Redrawing resizes the photo and leaves behind its metadata, location included.
function draw(bitmap,max,quality){
  const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');
  c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  x.drawImage(bitmap,0,0,c.width,c.height);
  return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error()),'image/jpeg',quality));
}
async function send(file,img,status){
  let bitmap;
  try{bitmap=await createImageBitmap(file)}catch{status.textContent="Can't open this file. Try a JPEG.";return}
  try{
    status.textContent='Uploading…';
    const [photo,thumb]=[await draw(bitmap,3000,.75),await draw(bitmap,480,.75)];
    img.src=URL.createObjectURL(thumb);
    const form=new FormData();form.append('photo',photo,file.name);form.append('thumb',thumb,'thumb.jpg');
    const res=await fetch('/photos',{method:'POST',body:form,redirect:'error'}),reply=await res.json();
    status.textContent=res.ok?'Uploaded':reply.error;
  }catch{status.textContent="Didn't upload. Reload this page and try again."}
  finally{bitmap.close()}
}
function add(files){for(const file of files){
  const li=document.createElement('li'),img=document.createElement('img'),box=document.createElement('div'),status=document.createElement('div');
  img.alt='';box.textContent=file.name;status.textContent='Waiting…';box.append(status);li.append(img,box);list.append(li);
  queue=queue.then(()=>send(file,img,status));
}}
pick.addEventListener('change',()=>{add(pick.files);pick.value=''});
for(const t of ['dragover','dragleave','drop'])addEventListener(t,e=>{e.preventDefault();drop.classList.toggle('over',t==='dragover');if(t==='drop')add(e.dataTransfer.files)});
`);
