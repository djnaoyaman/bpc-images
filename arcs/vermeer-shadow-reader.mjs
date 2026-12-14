const t=document.querySelector('[data-toggle-ja]');
if(t){
 const els=[...document.querySelectorAll('[data-ja]')];
 const set=(on)=>{for(const el of els)el.hidden=!on;t.setAttribute('aria-pressed',String(on));t.textContent='和訳 '+(on?'ON':'OFF');};
 let on=false;try{on=localStorage.getItem('road-shadow-ja')==='on'}catch{}
 set(on);t.hidden=false;
 t.addEventListener('click',()=>{on=t.getAttribute('aria-pressed')!=='true';set(on);try{localStorage.setItem('road-shadow-ja',on?'on':'off')}catch{};});
}
const b=document.querySelector('[data-share]');
if(b){b.hidden=false;b.addEventListener('click',async()=>{
 const url=document.querySelector('link[rel=canonical]').href,title=document.querySelector('h1').textContent;
 try{if(navigator.share){await navigator.share({url,title});return;}await navigator.clipboard.writeText(url);document.querySelector('[data-share-status]').textContent='リンクをコピーしました。';}
 catch(e){if(e?.name!=='AbortError'){document.querySelector('[data-share-status]').textContent=url;}}
});}

// Keep the credited collection link usable if a third-party image fails.
for(const im of document.querySelectorAll('img.painting')) {
 const fallback=()=>{if(im.dataset.artFallback){const alt=im.dataset.artFallback;delete im.dataset.artFallback;im.src=alt;}else im.hidden=true;};
 im.addEventListener('error',fallback);
 if(im.complete&&!im.naturalWidth)fallback();
}
