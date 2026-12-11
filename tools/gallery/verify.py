import json, re, sys, collections
from pathlib import Path
from urllib.parse import urlparse
from xml.etree import ElementTree as ET
from html.parser import HTMLParser
out=Path(sys.argv[1]) if len(sys.argv)>1 else Path('dist')
mf=Path(sys.argv[2]) if len(sys.argv)>2 else Path('migration-manifest.json')
m=json.loads(mf.read_text()); base=m['base']
root=ET.parse(out/'sitemap.xml').getroot()
ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9','i':'http://www.google.com/schemas/sitemap-image/1.1'}
pages={p.find('s:loc',ns).text:[a.text for a in p.findall('i:image/i:loc',ns)] for p in root}
assert len(pages)==1+m['arcs']+m['episodes']
checkout={r['path']:r for r in m['paths']}
assert len(checkout)==m['assets']
class Collector(HTMLParser):
 def __init__(self):
  super().__init__();self.links=[];self.images=[];self.lang=None;self.h1=0;self.canonical=None;self.desc=None;self.readJson=False;self.json=''
 def handle_starttag(self,t,a):
  a=dict(a)
  if t=='html':self.lang=a['lang']
  if t=='h1':self.h1+=1
  if t=='a':self.links.append(a['href'])
  if t=='img':self.images.append(a)
  if t=='link' and a.get('rel')=='canonical':self.canonical=a['href']
  if t=='meta' and a.get('name')=='description':self.desc=a['content']
  if t=='script' and a.get('type')=='application/ld+json':self.readJson=True
 def handle_endtag(self,t):
  if t=='script':self.readJson=False
 def handle_data(self,x):
  if self.readJson:self.json+=x
descriptions=set(); core_episodes=set();total=0
for p, images in pages.items():
 assert p.startswith(base),p
 name=p.removeprefix(base) or 'index.html'
 site=Collector();site.feed((out/name).read_text())
 assert site.canonical==p and site.lang=='ja' and site.h1==1 and site.desc and site.desc not in descriptions,p
 assert site.images and all(im.get('alt','').strip() for im in site.images),p
 descriptions.add(site.desc)
 assert m['main'] in site.links,p
 data=json.loads(site.json); assert data['@type']=='ImageGallery' and data['url']==p
 for l in set(site.links):
  if l.startswith(base):
   assert l in pages,l
 if name.startswith('episodes/'):
  i=Path(name).stem; episode=m.get('workUrls',{}).get(i,m['main']+'#/read/'+i)
  assert site.links.count(episode)==len(site.images)+1,(p, 'must link every panel + episode CTA')
  core_episodes.add(episode)
  assert data['about']['url']==episode
  assert len(data['image'])==len(images)==len(site.images)
  for actual, ld in zip(site.images,data['image']):
   url=actual['src']; assert url.startswith(m['assetBase']) and url in images,p
   asset=url.removeprefix(m['assetBase'])
   assert asset in checkout and any(ref['episode']==i and ref['alt']==actual['alt'] for ref in checkout[asset]['refs']),asset
   assert ld['contentUrl']==url and ld['description']==actual['alt'] and ld['width']==int(actual['width']) and ld['height']==int(actual['height'])
   total+=1
assert len(core_episodes)==m['episodes']
assert total==sum(len(x['refs']) for x in checkout.values())
assert 'Sitemap: '+base+'sitemap.xml' in (out/'robots.txt').read_text()
assert (out/'.nojekyll').exists()
print(f'PASS {len(pages)} pages / {total} panels / {len(core_episodes)} cross-site episode routes / alt, image schema, structural links, sitemap and canonicals')
