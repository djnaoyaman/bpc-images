#!/usr/bin/env python3
"""Copy visual assets from a reviewed public Git commit, with independent byte proof."""
import hashlib, json, os, re, subprocess, sys
from pathlib import Path
src=Path(sys.argv[1]).resolve(); dest=Path(sys.argv[2]).resolve(); lock=Path(sys.argv[3])
m=json.loads(lock.read_text())
assert re.fullmatch(r'[0-9a-f]{40}',m['sourceCommit'])
assert re.fullmatch(r'[0-9a-f]{40}',m['sourceTree'])
run=lambda *args: subprocess.check_output(['git','-C',str(src),*args])
assert run('rev-parse',m['sourceCommit']+'^{tree}').decode().strip()==m['sourceTree']
seen=set(); sizes=0
for item in m['images']:
 p,h,n=(item[k] for k in ('path','sha','size'))
 assert re.fullmatch(r'(?:assets/[^\\]+|noir/[0-9]+/assets/[^\\]+|favicon\.ico)',p)
 assert re.search(r'\.(?:webp|png|jpe?g|svg|gif|avif|ico|bmp)$',p,re.I)
 assert all(x not in ('.','..','') and not x.startswith('.') for x in p.split('/'))
 assert re.fullmatch(r'[0-9a-f]{40}',h) and 0<n<64*1024**2 and p not in seen
 target=(dest/p).resolve();assert target.is_relative_to(dest)
 actual=run('rev-parse',m['sourceCommit']+':'+p).decode().strip();assert actual==h,(p,actual,h)
 blob=run('cat-file','blob',h); assert len(blob)==n and hashlib.sha1(f'blob {n}\0'.encode()+blob).hexdigest()==h,p
 target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(blob); seen.add(p); sizes+=n
assert sizes==m['totalBytes'] and len(seen)==m['files']
print(json.dumps({'sourceCommit':m['sourceCommit'],'count':len(seen),'bytes':sizes}))
