#!/usr/bin/env python3
"""Build crawl queues: team pages first, then player pages (sitemaps only).

Team roster links are merged into the player queue by `merge_rosters.py`
after team pages are crawled.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SM = ROOT / "raw" / "sitemaps"
STATE = ROOT / ".state"
BASE = "https://www.2kratings.com"


def locs(name):
    xml = (SM / name).read_text(encoding="utf-8")
    return [u.strip() for u in re.findall(r"<loc>(.*?)</loc>", xml)]


def norm_url(u):
    u = u.strip()
    if u.startswith("/"):
        u = BASE + u
    u = u.split("#")[0].rstrip("/")
    return u


def key_for(u):
    path = u.replace(BASE, "").strip("/")
    return path.replace("/", "__")


def write_jsonl(path, rows):
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def main():
    STATE.mkdir(exist_ok=True)
    # ---- team pages (scope: NBA 2K27 only, no WNBA) ----
    team_urls = set()
    for u in locs("teams-sitemap.xml"):
        team_urls.add(norm_url(u))
    team_urls.add(norm_url("/teams/free-agency"))
    team_urls = sorted(u for u in team_urls if re.search(r"/teams/", u) and not u.startswith(BASE + "/wnba-teams/"))
    teams_q = [{"url": u, "key": key_for(u), "type": "team"} for u in team_urls]
    write_jsonl(STATE / "team_queue.jsonl", teams_q)

    # ---- player pages from sitemaps (seeds) ----
    nba = []
    for name in ["post-sitemap.xml", "post-sitemap2.xml", "post-sitemap3.xml"]:
        nba += locs(name)
    players = {}
    for u in nba:
        u = norm_url(u)
        # player pages live at the site root (no directory segment in path)
        if re.match(r"^https://www\.2kratings\.com/[^/]+$", u):
            players[u] = {"url": u, "key": key_for(u), "type": "player", "seed": "nba_sitemap"}
    # sitemap entries outside expected patterns
    for u in nba:
        uu = norm_url(u)
        if uu not in players:
            print("SKIP unexpected sitemap loc:", uu, file=sys.stderr)
    rows = sorted(players.values(), key=lambda r: r["url"])
    write_jsonl(STATE / "player_queue_seed.jsonl", rows)
    print(f"team_queue={len(teams_q)} player_seed={len(rows)}")


if __name__ == "__main__":
    main()
