#!/usr/bin/env python3
"""Scan discovery HTML (lists + countries) for player links not already in the main queue."""
import gzip, json, re
from pathlib import Path
from urllib.parse import urljoin, urlparse
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parent.parent; STATE=ROOT/'.state'
BASE='https://www.2kratings.com'
# root-level static pages from page-sitemap (not players)
static=set(re.findall(r'<loc>https://www\.2kratings\.com/([^/<]+)/?</loc>',(ROOT/'raw/sitemaps/page-sitemap.xml').read_text()))
static |= {'wp-json','wp-content','wp-admin','wp-login.php','feed','sitemap_index.xml'}
queue={json.loads(l)['url'] for l in open(STATE/'player_queue.jsonl')}
found={}
files=sorted((ROOT/'raw/discovery_html').glob('*.html.gz'))
for p in files:
    h=gzip.open(p,'rt',encoding='utf-8').read(); s=BeautifulSoup(h,'lxml')
    page_url=next((json.loads(l)['url'] for l in open(STATE/'extra_queue.jsonl') if json.loads(l)['key']==p.name[:-8]),None)
    main=s.find('main') or s
    for a in main.find_all('a',href=True):
        u=urljoin(page_url or BASE+'/',a['href']).split('#')[0].split('?')[0].rstrip('/')
        pu=urlparse(u)
        if pu.netloc not in ('www.2kratings.com','2kratings.com'): continue
        path=pu.path
        slug=None
        if path.startswith('/wnba/') or path.startswith('/wnba-teams/'):
            continue  # WNBA excluded from scope
        if re.match(r'^/[a-z0-9][a-z0-9-]*$',path):
            sl=path[1:]
            if sl not in static: slug=sl
        if not slug: continue
        url=BASE+'/'+slug
        if url in queue: continue
        found.setdefault(url,{'url':url,'key':slug.replace('/','__'),'type':'player','seed':'extra_discovery','sources':[]})['sources'].append(p.name[:-8])
print('scanned files',len(files),'extra player urls found',len(found))
out=sorted(found.values(),key=lambda x:x['url'])
with open(STATE/'extra_player_queue.jsonl','w') as f:
    for r in out: f.write(json.dumps(r,ensure_ascii=False)+'\n')
for r in out[:40]: print(' ',r['url'],'<-',r['sources'][:3])
