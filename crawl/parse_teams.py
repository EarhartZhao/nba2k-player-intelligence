#!/usr/bin/env python3
"""Parse team pages -> data/teams.jsonl + data/team_rosters.jsonl (discovery + cross-check)."""
import gzip
import json
import re
from pathlib import Path
from urllib.parse import urlparse

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw" / "html"
DATA = ROOT / "data"
DATA.mkdir(exist_ok=True)
BASE = "https://www.2kratings.com"


def norm_ws(s):
    return re.sub(r"\s+", " ", s or "").strip()


def norm_url(u):
    if u.startswith("/"):
        u = BASE + u
    return u.split("#")[0].rstrip("/")


def player_key_from_url(u):
    return urlparse(u).path.strip("/").replace("/", "__")


def build_type_map():
    """Use the category index pages already captured to classify team slugs."""
    m = {}
    for fname, ttype, league in [
        ("idx-current.html", "current", "NBA"),
        ("idx-gleague.html", "g_league", "NBA"),
        ("idx-fiba.html", "fiba", "NBA"),
        ("idx-allstar.html", "all_star", "NBA"),
    ]:
        p = ROOT / "raw" / "discovery" / fname
        if not p.exists():
            continue
        s = BeautifulSoup(p.read_text(encoding="utf-8"), "lxml")
        main = s.find("main") or s
        for a in main.find_all("a", href=True):
            h = a["href"]
            if re.search(r"^https?://www\.2kratings\.com/teams/", h):
                slug = urlparse(h).path.strip("/").split("/")[-1]
                m[slug] = (ttype, league)
    return m


def classify(key, h1, slug, typemap):
    if key.startswith("wnba-teams__"):
        if slug in ("wnba-free-agency",):
            return "wnba_free_agency", "WNBA"
        return "wnba", "WNBA"
    if slug in typemap:
        return typemap[slug]
    if slug == "free-agency":
        return "free_agency", "NBA"
    if slug.startswith("all-time-"):
        return "all_time", "NBA"
    if re.match(r"^\d{4}-\d{2}-", slug):
        return "classic", "NBA"
    if slug.startswith("all-decade-"):
        return "all_decade", "NBA"
    return "other", "NBA"


def parse_team(path, typemap):
    key = path.name.replace(".html.gz", "")
    html = gzip.open(path, "rt", encoding="utf-8").read()
    s = BeautifulSoup(html, "lxml")
    title = norm_ws(s.title.get_text()) if s.title else ""
    h1 = norm_ws(s.h1.get_text(" ", strip=True)) if s.h1 else ""
    slug = key.split("__", 1)[1] if "__" in key else key
    league_raw = key.split("__", 1)[0]
    is_wnba_path = league_raw == "wnba-teams"
    page_url_path = f"/{'wnba-teams' if is_wnba_path else 'teams'}/{slug}"
    ttype, league = classify(key, h1, slug, typemap)
    table = s.find("table")
    rows = []
    if table:
        for tr in table.find_all("tr"):
            name_a = tr.select_one("a.player-name")
            if not name_a:
                continue
            tds = tr.find_all("td", recursive=False)
            if len(tds) < 3:
                continue
            purl = norm_url(name_a.get("href"))
            pname = norm_ws(name_a.get_text(" ", strip=True)) or name_a.get("data-full", "")
            tds_second = tds[1]
            # positions from /lists/<position> links; height from /lists/<n>-height link
            positions = []
            height = None
            for a in tds_second.select("a[href]"):
                href = a.get("href", "")
                if re.match(r"^(/lists/|https://www\.2kratings\.com/lists/)", href):
                    tail = href.rstrip("/").split("/")[-1]
                    if re.search(r"-height$", tail):
                        height = norm_ws(a.get_text(" ", strip=True))
                    elif tail in {"point-guard", "shooting-guard", "small-forward", "power-forward", "center", "guard", "forward", "backcourt", "frontcourt"}:
                        positions.append(a.get_text(" ", strip=True))
            arch_el = tds_second.select_one(".optional-info")
            archetype = norm_ws(arch_el.get_text(" ", strip=True).lstrip("|").strip()) if arch_el else None
            if not archetype:
                archetype = None
            badge_el = tds_second.select_one(".badge-icon span")
            badge_count = None
            if badge_el:
                try:
                    badge_count = int(norm_ws(badge_el.get_text()))
                except ValueError:
                    pass
            honors = [norm_ws(i.get("title", "")) for i in tds_second.select(".all-star-badge-list img[title]")]
            rank_txt = norm_ws(tds[0].get_text()) if tds else ""
            m = re.match(r"(\d+)", rank_txt)
            rank = int(m.group(1)) if m else None
            ovr_el = tds[2].select_one(".attribute-box")
            ovr_txt = ovr_el.get_text(strip=True) if ovr_el else norm_ws(tds[2].get_text())
            try:
                overall = int(ovr_txt)
            except ValueError:
                overall = None
            def int_cell(idx):
                if idx >= len(tds):
                    return None
                el = tds[idx].select_one(".attribute-box")
                txt = el.get_text(strip=True) if el else norm_ws(tds[idx].get_text())
                try:
                    return int(txt)
                except ValueError:
                    return None
            attrs = {}
            for ak, av in tr.attrs.items():
                if ak.startswith("data-") and isinstance(av, str):
                    attrs[ak[5:]] = av
            rows.append({
                "rank": rank,
                "player_name": pname,
                "player_url": purl,
                "player_key": player_key_from_url(purl),
                "positions": positions,
                "height": height,
                "archetype": archetype,
                "badge_count_on_roster": badge_count,
                "honors": honors,
                "overall": overall,
                "three_point": int_cell(3),
                "driving_dunk": int_cell(4),
                "roster_attributes": attrs,
            })
    team = {
        "key": key,
        "slug": slug,
        "url": BASE + page_url_path,
        "name": h1,
        "title": title,
        "league": league,
        "team_type": ttype,
        "roster_count": len(rows),
        "best_overall": max((r["overall"] for r in rows if r["overall"] is not None), default=None),
    }
    roster_rows = []
    for r in rows:
        rr = {"team_key": key, "team_slug": slug, "team_name": h1, "team_type": ttype, "league": league}
        rr.update(r)
        roster_rows.append(rr)
    return team, roster_rows


def main():
    typemap = build_type_map()
    teams, rosters = [], []
    # Scope: NBA 2K27 only (WNBA excluded at user request).
    for path in sorted(RAW.glob("teams__*.html.gz")):
        t, rr = parse_team(path, typemap)
        teams.append(t)
        rosters.extend(rr)
    with open(DATA / "teams.jsonl", "w", encoding="utf-8") as f:
        for t in teams:
            f.write(json.dumps(t, ensure_ascii=False) + "\n")
    with open(DATA / "team_rosters.jsonl", "w", encoding="utf-8") as f:
        for r in rosters:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    from collections import Counter
    print("teams:", len(teams), "roster rows:", len(rosters), "unique players:", len({r['player_url'] for r in rosters}))
    print("team types:", dict(Counter(t["team_type"] for t in teams)))
    print("roster rows by type:", dict(Counter(r["team_type"] for r in rosters)))
    print("empty rosters:", [(t["slug"], t["roster_count"]) for t in teams if t["roster_count"] == 0][:20])


if __name__ == "__main__":
    main()
