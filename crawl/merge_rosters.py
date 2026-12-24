#!/usr/bin/env python3
"""Merge sitemap seeds with team-roster discovered player links -> .state/player_queue.jsonl (NBA only)."""
import json, re
from pathlib import Path
from urllib.parse import urlparse
ROOT=Path(__file__).resolve().parent.parent; STATE=ROOT/'.state'; DATA=ROOT/'data'
BASE='https://www.2kratings.com'
def pkey(u): return urlparse(u).path.strip('/').replace('/','__')
seed=[json.loads(l) for l in open(STATE/'player_queue_seed.jsonl',encoding='utf-8') if l.strip()]
rost=[json.loads(l) for l in open(DATA/'team_rosters.jsonl',encoding='utf-8') if l.strip()]
players={r['url']:{**r,'sources':['sitemap']} for r in seed if '/wnba/' not in r['url']}
added=[]
for r in rost:
    u=r['player_url']
    if '/wnba/' in u or r.get('league')=='WNBA': continue
    if u not in players:
        players[u]={'url':u,'key':pkey(u),'type':'player','seed':'team_roster','sources':['team_roster']}
        added.append((u,r['player_name']))
    elif 'team_roster' not in players[u]['sources']:
        players[u]['sources'].append('team_roster')
rows=sorted(players.values(),key=lambda r:r['url'])
with open(STATE/'player_queue.jsonl','w',encoding='utf-8') as f:
    for r in rows: f.write(json.dumps(r,ensure_ascii=False)+'\n')
wnba=[r for r in rows if '/wnba/' in r['url']]
print('seed',len(seed),'union',len(rows),'added_from_rosters',len(added),'wnba_in_queue',len(wnba))
print('added sample',added[:8])
