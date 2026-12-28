// Small synthetic local fixture verifies the same generator used for future editions.
// It intentionally never reads any external work, invokes the pinned import, or changes production pages.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'road-mina-fixture-'));
try {
 const input=path.join(dir,'content.mjs'), manifest=path.join(dir,'manifest.json');
 await fs.writeFile(input, 'export const countries=[{id:"fixture",name:"Fixture",title:"Local fixture"}]; export const episodes=[{id:"fixture-01",countryId:"fixture",status:"published",chapterNumber:1,title:"Synthetic article",panels:[{src:"./assets/local/example.webp",alt:"Synthetic panel",width:1000,height:800}]}];');
 const out=path.join(dir,'prod');
 execFileSync(process.execPath,[path.join(root,'tools/gallery/build.mjs'),'--input='+input,'--out='+out,'--manifest='+manifest],{cwd:root});
 execFileSync(process.execPath,[path.join(root,'tools/gallery/update-mina.mjs'),out,'--check'],{cwd:root});
 for(const f of ['mina-analytics.js','mina-consent.css'])assert.deepEqual(await fs.readFile(path.join(out,f)),await fs.readFile(path.join(root,f)));
 assert.equal(JSON.parse(await fs.readFile(manifest,'utf8')).episodes,1);
 const preview=path.join(dir,'preview');
 execFileSync(process.execPath,[path.join(root,'tools/gallery/build.mjs'),'--input='+input,'--out='+preview,'--manifest='+manifest,'--base=https://example.invalid/preview/'],{cwd:root});
 for(const f of ['index.html','arcs/fixture.html','episodes/fixture-01.html'])assert(!/data-mina-page|data-mina-consent/.test(await fs.readFile(path.join(preview,f),'utf8')));
 console.log('PASS generator production fixture, sitemap, exact loader, preview excluded');
}finally{await fs.rm(dir,{recursive:true,force:true})}
