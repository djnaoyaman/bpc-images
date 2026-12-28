"""Compare selected public files to the release commit without executing scripts."""
import concurrent.futures as cf
import hashlib
import os
from pathlib import Path
import subprocess
import time
from urllib.parse import quote
from urllib.request import Request,urlopen
import json

repo=os.environ['GITHUB_REPOSITORY']
name=repo.split('/')[1]
assert repo.startswith('djnaoyaman/') and os.environ.get('GITHUB_EVENT_NAME')=='push'
config=Path(__file__).with_name('publication.json')
cfg=json.loads(config.read_text()) if config.exists() else {}
prefix='https://djnaoyaman.github.io/'+(name+'/' if name!='djnaoyaman.github.io' else '')
assert cfg.get('site_url',prefix)==prefix
root=Path(cfg.get('public_root','.'))
paths=['index.html','sitemap.xml']
if name=='kikizake-university':
    paths+=['radio/index.html','essays/index.html','essays/e13/index.html','radio/shiwa-kingyo-logo.png','radio/mineralion-logo.png','directory.js','mina.js']
if name=='tetsugaku-collection': paths+=['collection.js','routes.js','prints/gate.webp']
paths+=cfg.get('live_samples',[])
expected={}
for p in set(paths):
    assert not p.startswith('/') and '..' not in Path(p).parts
    expected[p]=hashlib.sha256((root/p).read_bytes()).digest()
def match(p):
    url=prefix+quote(p.removesuffix('index.html') if Path(p).name=='index.html' else p)
    try:
        with urlopen(Request(url,headers={'Cache-Control':'no-cache','User-Agent':'MINA-publication-check/2'}),timeout=12) as result:
            return result.status==200 and result.url==url and hashlib.sha256(result.read()).digest()==expected[p]
    except (OSError,ValueError) as e:
        print(p,str(e))
        return False
def wait_for_pages():
    sha=os.environ['GITHUB_SHA']
    endpoint='https://api.github.com/repos/'+repo+'/actions/runs?event=dynamic&branch=main&per_page=20'
    req=Request(endpoint,headers={'Authorization':'Bearer '+os.environ['GH_TOKEN']})
    for _ in range(24):
        with urlopen(req,timeout=15) as result:
            runs=json.load(result)['workflow_runs']
        pages=[r for r in runs if r['name']=='pages build and deployment']
        if any(r['head_sha']==sha for r in pages):
            assert pages[0]['head_sha']==sha, 'Pages superseded this deployment'
            release=pages[0]
            if release['status']=='completed':
                assert release['conclusion']=='success',release['html_url']
                print('Pages published',sha,release['html_url'])
                return
        time.sleep(10)
    raise SystemExit('Pages has not finished for '+sha)
wait_for_pages()
pending=set(paths)
with cf.ThreadPoolExecutor(max_workers=4) as pool:
    for delay in [0,10,20,30,45,60,75]:
        time.sleep(delay)
        queued=sorted(pending)
        for p,ok in zip(queued,pool.map(match,queued)):
            if ok: pending.remove(p)
        if not pending: break
        print('Waiting for Pages:',sorted(pending),flush=True)
summary=f"Public files matching {os.environ['GITHUB_SHA'][:12]}: {len(expected)-len(pending)}/{len(expected)}"
print(summary)
with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:
    print(summary,file=f)
    for p in sorted(expected):print('-',p,'(pending)' if p in pending else '(verified)',file=f)
if pending: raise SystemExit('Check the Pages deployment and current main before reverting any change.')
