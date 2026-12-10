const gallerySearch={"base":"https://djnaoyaman.github.io/bpc-images/"};
;(()=>{
 const section=document.querySelector('.search'),input=document.getElementById('q'),list=document.getElementById('search-list'),status=document.getElementById('search-status');
 if(!section||!input||!list||!status)return;
 const fold=x=>String(x).normalize('NFKC').toLocaleLowerCase('ja').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
 section.hidden=false;let data,attempt=0;
 input.addEventListener('input',async()=>{
  const stamp=++attempt, q=fold(input.value).trim().split(/\s+/).filter(Boolean);list.replaceChildren();status.textContent='';
  if(!q.length)return;
  try{
   if(!data){const res=await fetch(new URL('search-index.json',gallerySearch.base));if(!res.ok)throw Error('index');data=await res.json();}
   if(stamp!==attempt)return;
   const found=data.flatMap(e=>{
    const episodeContext=fold([e.title,e.place,e.summary].join(' '));
    if(q.every(t=>episodeContext.includes(t)))return [{episode:e}];
    const p=e.panels.find(p=>q.every(t=>(episodeContext+' '+fold(p.text)).includes(t)));
    return p?[{episode:e,p}]:[];
   });
   status.textContent=found.length?found.length+'話が見つかりました'+(found.length>25?'（先頭25話を表示）':'')+'。':'該当する場面は見つかりませんでした。';
   for(const {episode:e,p} of found.slice(0,25)){
    const li=document.createElement('li'), a=document.createElement('a');
    a.href=e.page+(p?'#panel-'+p.n:'');a.textContent=e.title+(p?' ／ 第'+p.n+'コマ':'');
    li.append(a);if(p)li.append(document.createTextNode('　'+p.text));list.append(li);
   }
  }catch{if(stamp===attempt)status.textContent='検索を読み込めません。下の「編から探す」を使えます。';}
 });
})();
