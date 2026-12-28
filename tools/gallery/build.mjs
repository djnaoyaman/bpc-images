import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {decorate} from './mina.mjs';

const config = Object.fromEntries(process.argv.slice(2).map(s => {
 const m=s.match(/^--([a-z-]+)=(.*)$/); if(!m)throw Error('Expected --key=value: '+s);return m.slice(1);
}));
const assertURL=(value)=>{const u=new URL(value);assert.equal(u.protocol,'https:');assert(!u.search&&!u.hash);assert(u.pathname.endsWith('/'));return u.href};
const main=assertURL(config.main??'https://djnaoyaman.github.io/bpc-site/');
const base=assertURL(config.base??'https://djnaoyaman.github.io/bpc-images/');
const assetBase=assertURL(config['asset-base']??base);
const out=path.resolve(config.out??'dist');
const input=config.input??'input/data/content.mjs';
const {countries,episodes}=await import(pathToFileURL(path.resolve(input)).href);
// A pinned pre-migration archive has no public-pages.mjs. Current sources
// carry the published route registry; do not guess unpublished links.
const publishedRouteFile=path.resolve(config['public-pages']??path.join(path.dirname(input),'public-pages.mjs'));
const hasPublishedRoutes=await fs.stat(publishedRouteFile).then(x=>x.isFile(),e=>{if(e.code==='ENOENT'&&!config['public-pages'])return false;throw e;});
const publicRoutes=hasPublishedRoutes?(await import(pathToFileURL(publishedRouteFile).href)).publicPages:null;
const listPath=id=>{
 if(!publicRoutes)return '#/explore?country='+id;
 assert(publicRoutes.journeys.includes(id),'Missing published journey '+id);
 return 'journeys/'+id+'/';
};
const workPath=(id,arc)=>{
 if(!publicRoutes)return '#/read/'+id;
 assert.equal(publicRoutes.episodes[id],arc,'Missing published episode '+id);
 return listPath(arc)+id+'/';
};
const only=config.arcs?new Set(config.arcs.split(',')):null;
const known = new Set(countries.map(x=>x.id)); if(only)for(const id of only)assert(known.has(id),'Unknown arc: '+id);
const slug = s=>{assert.match(s,/^[a-z0-9-]+$/);return s};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safePath=s=>{const [p]=s.split('?');assert.match(p,/^\.\/(?:assets\/|noir\/\d+\/assets\/)(?:[\w-]+\/)*[\w.-]+\.(?:jpe?g|webp|png|avif)$/i);assert(!p.includes('..'));return p.slice(2);};
const jsJson=x=>JSON.stringify(x).replace(/[<&]/g,c=>c==='<'?'\\u003c':'\\u0026');
const clean=s=>String(s??'').trim();
const shorten=(s,n)=>Array.from(s).length>n?Array.from(s).slice(0,n-1).join('')+'…':s;
const byCountry = new Map(countries.map(c=>[slug(c.id),c]));
const chosen=episodes.filter(e=>e.status==='published'&&(!only||only.has(e.countryId)));
const paths=new Set(), ids=new Set(), referential = {}, rows=[];
const episodesByArc=new Map();const href=(p)=>new URL(p,base).href;
await fs.mkdir(out,{recursive:true});
async function write(f,s){assert(!f.startsWith('/')&&!f.includes('..'));const p=path.join(out,f);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,s);}
for(const e of chosen){
 const id=slug(e.id), c=byCountry.get(e.countryId);assert(c&&e.panels?.length&&clean(e.title)&&!ids.has(id),id);ids.add(id);
 assert(Number.isInteger(e.chapterNumber)&&e.chapterNumber>0,id);
 const work=new URL(workPath(id,c.id),main).href, page='episodes/'+id+'.html';
 const pics=e.panels.map((p,i)=>{
  const assetPath=safePath(p.src), alt=clean(p.alt);
  assert(alt && Number.isSafeInteger(p.width)&&Number.isSafeInteger(p.height)&&p.width>0&&p.height>0, id+' panel '+(i+1));
  const n=i+1, image=new URL(assetPath,assetBase).href, fragment='panel-'+n;
  const caption=clean(p.caption);
  paths.add(assetPath);
  (referential[assetPath]??=[]).push({episode:id,panel:n,alt,source:p.src});
  return {n,assetPath,image,alt,caption,width:p.width,height:p.height,fragment};
 });
 const item={id,page,url:href(page),title:e.title,number:e.chapterNumber,arc:c.id,country:c.name,work,place:clean(e.place),summary:clean(e.summary),pics};
 rows.push(item);if(!episodesByArc.has(c.id))episodesByArc.set(c.id,[]);episodesByArc.get(c.id).push(item);
}
assert(rows.length&&paths.size,'No eligible published images');
const arcs=countries.filter(c=>episodesByArc.has(c.id)).map(c=>({...c,page:'arcs/'+c.id+'.html',items:episodesByArc.get(c.id)}));
const siteName='Road Talk 画像ギャラリー';
const keyline = (e)=>e.country+'編 ／ 第'+e.number+'話';
const linkMain='<a href="'+esc(main)+'">Road Talk 本編へ</a>';
const itemName=(e)=>keyline(e)+'「'+e.title+'」';
const genericDesc = '旅の漫画「Road Talk」の公開コマ画像。編や各話から絵を探して、対応する話を本編で読めます。';
const articleThumb=(e,cover,child=false)=>{
 const cls=child?' card-small':'';
 return '<li class="card'+cls+'"><img src="'+esc(cover.image)+'" alt="'+esc(cover.alt)+'" width="'+cover.width+'" height="'+cover.height+'" loading="lazy" decoding="async"><div>';
};
function schemaGraph(url,name,description,mainUrl,imgs){
 return {'@context':'https://schema.org','@type':'ImageGallery','@id':url+'#gallery',url,name,description,inLanguage:'ja',isPartOf:{'@type':'WebSite',name:'Road Talk',url:main},...(mainUrl?{about:{'@type':'CreativeWork',name,url:mainUrl}}:{}),...(imgs.length?{image:imgs}:{})};
}
function layout({p,title,desc,hero,body,json,cover,script=false}){
 const url=href(p), shownTitle=title===siteName?siteName:title+' | '+siteName;
 const metaDesc=shorten(desc,148);
 return decorate(`<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(shownTitle)}</title>
<meta name="description" content="${esc(metaDesc)}"><link rel="canonical" href="${esc(url)}"><meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(siteName)}"><meta property="og:locale" content="ja_JP"><meta property="og:title" content="${esc(shownTitle)}"><meta property="og:description" content="${esc(metaDesc)}"><meta property="og:url" content="${esc(url)}">
${cover?`<meta property="og:image" content="${esc(cover.image)}"><meta property="og:image:alt" content="${esc(cover.alt)}"><meta property="og:image:width" content="${cover.width}"><meta property="og:image:height" content="${cover.height}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image:alt" content="${esc(cover.alt)}">`:''}
<link rel="stylesheet" href="${esc(href('gallery.css'))}"><script type="application/ld+json">${jsJson(json)}</script>${script?`<script src="${href('search.js')}" defer></script>`:''}</head>
<body><a class="skip" href="#main">本文へ</a><header class="site"><a class="brand" href="${esc(base)}">Road Talk <span>画像ギャラリー</span></a>${linkMain}</header><main id="main">${hero}${body}</main><footer>${linkMain}<a href="${esc(base)}">画像ギャラリーのトップ</a></footer></body></html>\n`,url);
}
const coverHome=rows[0].pics[0];
const homeBody='<section aria-labelledby="search-heading" class="search" hidden><h2 id="search-heading">画像の場面を探す</h2><label for="q">地名・編・話の名前・風景など</label><input id="q" type="search" placeholder="例：白樺、コザ、カヤトースト" maxlength="100"><p id="search-status" role="status"></p><ul id="search-list"></ul></section><section aria-labelledby="arc-heading"><h2 id="arc-heading">編から探す</h2><ul class="cards">'+arcs.map(c=>{
 const f=c.items[0], p=f.pics[0];
 return articleThumb(f,p)+'<h3><a href="'+esc(href(c.page))+'">'+esc(c.name)+'編</a></h3><p>'+esc(c.title)+'</p><p>'+c.items.length+'話</p><a href="'+esc(f.work)+'">本編の第'+f.number+'話へ</a></div></li>';
}).join('')+'</ul></section>';
await write('index.html',layout({p:'./',title:siteName,desc:genericDesc,cover:coverHome,hero:`<section class="hero"><p class="eyebrow">THE ART OF ROAD TALK</p><h1>${siteName}</h1><p>${genericDesc}</p><p>${arcs.length}編・${rows.length}話・${paths.size.toLocaleString('ja-JP')}枚</p></section>`,body:homeBody,json:schemaGraph(base,siteName,genericDesc,null,[]),script:true}));
for(const c of arcs){
 const title=c.name+'編の画像';
 const desc=c.name+'編「'+c.title+'」の漫画コマ。'+clean(c.mood);
 const work=new URL(listPath(c.id),main).href;
 const cover=c.items[0].pics[0];
 const body='<ul class="cards">'+c.items.map(e=>articleThumb(e,e.pics[0],true)+'<h2><a href="'+esc(e.url)+'">第'+e.number+'話 '+esc(e.title)+'</a></h2><p>'+esc(e.summary||e.place)+'</p><a href="'+esc(e.work)+'">この話を本編で読む</a></div></li>').join('')+'</ul>';
 await write(c.page,layout({p:c.page,title,desc,cover,hero:`<section class="hero"><p class="eyebrow">ROAD TALK / IMAGE ARCHIVE</p><h1>${esc(title)}</h1><p>${esc(c.title)}</p>${c.mood?'<p>'+esc(c.mood)+'</p>':''}<a class="cta" href="${esc(work)}">この編を本編で見る</a></section>`,body,json:schemaGraph(href(c.page),title,desc,work,[])}));
}
for(const e of rows){
 const c=byCountry.get(e.arc),title=itemName(e), desc=[title+'の漫画コマ。',e.place?'舞台：'+e.place+'。':'',e.summary].join('');
 const imgs=e.pics.map(p=>({'@type':'ImageObject','@id':e.url+'#'+p.fragment,name:e.title+'・第'+p.n+'コマ',contentUrl:p.image,description:p.alt,caption:p.caption||p.alt,width:p.width,height:p.height,representativeOfPage:p.n===1,isPartOf:{'@id':e.url+'#gallery'}}));
 const body='<section aria-label="話の画像"><ol class="panels">'+e.pics.map(p=>`<li><figure id="${p.fragment}"><img src="${esc(p.image)}" alt="${esc(p.alt)}" width="${p.width}" height="${p.height}"${p.n===1?' fetchpriority="high"':' loading="lazy"'} decoding="async"><figcaption><b>第${p.n}コマ</b><p>${esc(p.alt)}</p>${p.caption&&p.caption!==p.alt?'<p class="narration">'+esc(p.caption)+'</p>':''}<a href="${esc(e.work)}">この話をRoad Talkで読む</a></figcaption></figure></li>`).join('')+'</ol></section>';
 const hero=`<nav aria-label="パンくず"><a href="${esc(base)}">画像ギャラリー</a> / <a href="${esc(href('arcs/'+c.id+'.html'))}">${esc(c.name)}編</a></nav><section class="hero"><p class="eyebrow">${esc(keyline(e))}</p><h1>${esc(e.title)}</h1><p>${esc(e.place?e.place+'。':'')}${esc(e.summary)}</p><a class="cta" href="${esc(e.work)}">第${e.number}話を本編で読む</a></section>`;
 await write(e.page,layout({p:e.page,title,desc,hero,body,cover:e.pics[0],json:schemaGraph(e.url,title,desc,e.work,imgs)}));
}
const sitemapURL=(u,i=[])=>'<url><loc>'+esc(u)+'</loc>'+i.map(p=>'<image:image><image:loc>'+esc(p.image)+'</image:loc></image:image>').join('')+'</url>';
const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n';
await write('sitemap.xml',xml+[sitemapURL(base),...arcs.map(c=>sitemapURL(href(c.page))),...rows.map(e=>sitemapURL(e.url,e.pics))].join('\n')+'\n</urlset>\n');
const rootRobots='User-agent: *\nAllow: /\nSitemap: '+href('sitemap.xml')+'\n';await write('robots.txt',rootRobots);
await write('.nojekyll','');
await write('gallery.css',await fs.readFile(new URL('./gallery.css',import.meta.url)));
// These exact files are versioned at the repository root; never run the pinned importer for this analytics migration.
if(base==='https://djnaoyaman.github.io/bpc-images/')for(const f of ['mina-analytics.js','mina-consent.css'])await write(f,await fs.readFile(new URL('../../'+f,import.meta.url)));
await write('search.js','const gallerySearch='+jsJson({base})+';\n'+await fs.readFile(new URL('./search.js',import.meta.url),'utf8'));
await write('search-index.json',JSON.stringify(rows.map(e=>({id:e.id,title:itemName(e),page:e.url,work:e.work,place:e.place,summary:e.summary,panels:e.pics.map(p=>({n:p.n,text:p.alt,image:p.image}))})))+'\n');
const manifest={main,base,assetBase,workUrls:Object.fromEntries(rows.map(e=>[e.id,e.work])),arcs:arcs.length,episodes:rows.length,assets:paths.size,paths:Object.entries(referential).map(([k,refs])=>({path:k,source:new URL(k,main).href,destination:new URL(k,base).href,refs}))};
const manifestPath=config.manifest??'migration-manifest.json';
assert(!path.resolve(manifestPath).startsWith(out+path.sep),'Migration manifest must not be published');
await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({arcs:arcs.length,episodes:rows.length,assets:paths.size,files:rows.length+arcs.length+7,base,assetBase}));
