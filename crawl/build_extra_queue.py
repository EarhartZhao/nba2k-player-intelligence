#!/usr/bin/env python3
"""Discovery-only pages: all lists + countries pages from sitemaps (used to look for player pages missed by sitemap/rosters)."""
import json, re
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent; SM=ROOT/'raw/sitemaps'; STATE=ROOT/'.state'
BASE='https://www.2kratings.com'
rows=[]
for name,prefix in [('lists-sitemap.xml','lists'),('countries-sitemap.xml','countries')]:
    for u in re.findall(r'<loc>(.*?)</loc>',(SM/name).read_text(encoding='utf-8')):
        u=u.strip().rstrip('/')
        path=u.replace(BASE,'').strip('/')
        rows.append({'url':u,'key':path.replace('/','__'),'type':'discovery'})
seen=set(); out=[]
for r in rows:
    if r['key'] not in seen: seen.add(r['key']); out.append(r)
with open(STATE/'extra_queue.jsonl','w') as f:
    for r in out: f.write(json.dumps(r,ensure_ascii=False)+'\n')
print('extra discovery queue',len(out))
