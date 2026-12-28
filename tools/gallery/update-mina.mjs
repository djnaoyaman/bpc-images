// Only changes the existing, sitemap-listed published HTML. Never imports old Road Talk content.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {decorate,removeDecoration,validPath} from './mina.mjs';
const root = path.resolve(process.argv[2]||'.');
const check = process.argv.includes('--check');
const xml = fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]));
assert(urls.length);
const names = new Set();
for(const u of urls) {
 assert.equal(u.origin,'https://djnaoyaman.github.io');
 assert(validPath(u.pathname)); assert(!u.search&&!u.hash);
 const fname=u.pathname==='/bpc-images/'?'index.html':u.pathname.slice('/bpc-images/'.length);
 assert(!names.has(fname));names.add(fname);
 const file=path.join(root,fname);
 const old=fs.readFileSync(file,'utf8');
 assert(!/noindex/i.test(old.match(/<meta[^>]+name="robots"[^>]*>/i)?.[0]||''));
 const original=old.includes('data-mina-page=')?removeDecoration(old,u.pathname):old;
 const next=decorate(original,u.href);
 assert.equal(removeDecoration(next,u.pathname),original);
 if(check)assert.equal(old,next,'not migrated '+fname);
 else if(next!==old)fs.writeFileSync(file,next);
}
const walk=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?walk(path.join(dir,d.name)):[path.relative(root,path.join(dir,d.name))]);
const all=['index.html',...walk(path.join(root,'arcs')),...walk(path.join(root,'episodes'))].filter(x=>x.endsWith('.html'));
for(const f of all){
 const s=fs.readFileSync(path.join(root,f),'utf8');
 assert(!/googletagmanager\.com|google-analytics\.com|\bGTM-[A-Z0-9]+\b|\bG-[A-Z0-9]{7,}\b|gtag\s*\(/i.test(s), 'Unexpected direct tag '+f);
 if(!names.has(f)) assert(!/data-mina-page|data-mina-consent|mina-analytics\.js/.test(s),'non-sitemap path tagged '+f);
}
console.log('PASS', names.size, 'sitemap pages;', all.length-names.size,'excluded HTML files; generator decoration reversible; no old direct send');
