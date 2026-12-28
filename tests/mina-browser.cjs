// All HTTP(S) requests intercepted, including the production hostname. Never a real GA hit.
const { chromium } = require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),origin='https://djnaoyaman.github.io',prefix='/bpc-images/';
const urls=[...fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const work=urls.find(x=>x.includes('/episodes/')),next=urls.find(x=>x.includes('/arcs/'));
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
 try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  // Only in this fully intercepted browser to model an opted-in normal reader.
  await ctx.addInitScript(()=>Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false}));
  await ctx.addInitScript(()=>Object.defineProperty(Navigator.prototype,'userAgent',{get:()=> 'IsolatedReader'}));
  const tags=[];
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname==='www.googletagmanager.com'){
     tags.push(u.href);return route.fulfill({contentType:'text/javascript',body:'// intercepted: no network'});
   }
   if(u.origin!==origin||!u.pathname.startsWith(prefix))return route.abort();
   let f=path.resolve(root,decodeURIComponent(u.pathname.slice(prefix.length)));
   if(!f.startsWith(root+path.sep)&&f!==root)return route.abort();
   if(u.pathname.endsWith('/'))f=path.join(f,'index.html');
   if(!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,contentType:'text/plain',body:'Offline asset unavailable'});
   return route.fulfill({path:f});
  });
  const p=await ctx.newPage();
  const views=()=>p.evaluate(()=>Array.from(window.dataLayer||[]).filter(x=>x[0]==='event'&&x[1]==='page_view').map(x=>x[2]));
  await p.goto(origin+prefix,{waitUntil:'domcontentloaded'});const panel=p.locator('[data-mina-consent]');const toggle=panel.getByRole('button',{name:/アクセス解析の設定/});
  await toggle.waitFor();assert.equal(tags.length,0);assert.deepEqual(await views(),[]);
  await toggle.scrollIntoViewIfNeeded(); const box=await toggle.boundingBox();assert(box&&box.y>=0&&box.y+box.height<=844);
  await toggle.click();await panel.getByRole('button',{name:'許可する',exact:true}).click();
  await p.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view'));assert.equal((await views()).length,1);
  const search=p.locator('input[type=search]');if(await search.isVisible()){await search.fill('PRIVATE_VALUE'); assert.equal((await views()).length,1);assert(!JSON.stringify(await views()).includes('PRIVATE_VALUE'));}
  await p.goto(work,{waitUntil:'domcontentloaded'});await toggle.waitFor();assert.equal((await views()).length,1);assert.equal((await views())[0].page_location,work);
  await p.goto(next,{waitUntil:'domcontentloaded'});await toggle.waitFor();assert.equal((await views()).length,1);assert.equal((await views())[0].page_location,next);
  await toggle.click();await panel.getByRole('button',{name:'許可しない',exact:true}).click();
  await p.reload();await toggle.waitFor();assert.deepEqual(await views(),[]);
  await p.goto(origin+prefix+'arcs/vermeer-shadow.html',{waitUntil:'domcontentloaded'});assert.equal(await panel.count(),0);assert.deepEqual(await views(),[]);
  await p.goto(origin+prefix+'404.html');assert.equal(await panel.count(),0);assert.deepEqual(await views(),[]);
  assert(tags.every(x=>x==='https://www.googletagmanager.com/gtm.js?id=GTM-5C8NB8QH'));
  console.log('PASS mobile consent visible, opt-in, two detail pages, withdrawal, 404; all network intercepted.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
