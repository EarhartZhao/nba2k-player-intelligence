#!/usr/bin/env python3
"""Export parsed dataset to SQLite + JSONL + CSV.

Inputs : data/players.jsonl, data/teams.jsonl, data/team_rosters.jsonl
Outputs: data/nba2k27.sqlite, data/csv/*.csv
"""
import csv
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
CSV_DIR = DATA / "csv"
CSV_DIR.mkdir(parents=True, exist_ok=True)

ATTR_ORDER = [
    "three_point_shot", "mid_range_shot", "close_shot", "free_throw", "offensive_consistency", "shot_iq",
    "speed", "strength", "agility", "vertical", "hustle", "stamina", "overall_durability",
    "layup", "driving_dunk", "standing_dunk", "post_hook", "post_fade", "post_control", "draw_foul", "hands",
    "ball_handle", "speed_with_ball", "pass_accuracy", "pass_vision", "pass_iq",
    "block", "steal", "pass_perception", "interior_defense", "perimeter_defense", "defensive_consistency", "help_defense_iq",
    "defensive_rebound", "offensive_rebound",
]
ATTR_LABELS = {
    "three_point_shot": "Three-Point Shot", "mid_range_shot": "Mid-Range Shot", "close_shot": "Close Shot",
    "free_throw": "Free Throw", "offensive_consistency": "Offensive Consistency", "shot_iq": "Shot IQ",
    "speed": "Speed", "strength": "Strength", "agility": "Agility", "vertical": "Vertical", "hustle": "Hustle",
    "stamina": "Stamina", "overall_durability": "Overall Durability", "layup": "Layup", "driving_dunk": "Driving Dunk",
    "standing_dunk": "Standing Dunk", "post_hook": "Post Hook", "post_fade": "Post Fade", "post_control": "Post Control",
    "draw_foul": "Draw Foul", "hands": "Hands", "ball_handle": "Ball Handle", "speed_with_ball": "Speed with Ball",
    "pass_accuracy": "Pass Accuracy", "pass_vision": "Pass Vision", "pass_iq": "Pass IQ", "block": "Block",
    "steal": "Steal", "pass_perception": "Pass Perception", "interior_defense": "Interior Defense",
    "perimeter_defense": "Perimeter Defense", "defensive_consistency": "Defensive Consistency",
    "help_defense_iq": "Help Defense IQ", "defensive_rebound": "Defensive Rebound", "offensive_rebound": "Offensive Rebound",
}
CATEGORY_ORDER = ["outside_scoring", "athleticism", "inside_scoring", "playmaking", "defense", "rebounding", "intangibles", "potential", "total_attributes"]
CATEGORY_LABELS = {
    "outside_scoring": "Outside Scoring", "athleticism": "Athleticism", "inside_scoring": "Inside Scoring",
    "playmaking": "Playmaking", "defense": "Defense", "rebounding": "Rebounding", "intangibles": "Intangibles",
    "potential": "Potential", "total_attributes": "Total Attributes",
}


def load_jsonl(path):
    out = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                out.append(json.loads(line))
    return out


def jdump(x):
    return json.dumps(x, ensure_ascii=False, separators=(",", ":"))


def write_csv(name, fieldnames, rows):
    path = CSV_DIR / name
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow(r)
    return path


def main():
    players = load_jsonl(DATA / "players.jsonl")
    teams = load_jsonl(DATA / "teams.jsonl")
    rosters = load_jsonl(DATA / "team_rosters.jsonl")

    # ---------------- CSV: players wide ----------------
    base_cols = [
        "key", "url", "site_player_id", "name", "league", "page_type", "version_label", "team_name", "team_slug",
        "nationality", "jersey", "positions", "archetype", "height_display", "height_cm", "weight_display",
        "weight_lbs", "weight_kg", "wingspan_display", "wingspan_cm", "years_in_league", "years_in_league_label",
        "birthdate", "birthdate_iso", "hometown", "prior_to", "overall", "rating_available", "overall_delta",
    ]
    cat_cols = []
    for ck in CATEGORY_ORDER:
        cat_cols += [f"{ck}_grade", f"{ck}_grade_numeric", f"{ck}_delta"]
    badge_cols = ["badges_total", "badges_legendary", "badges_hall_of_fame", "badges_gold", "badges_silver", "badges_bronze"]
    hz_cols = ["hot_zones_hot", "hot_zones_neutral", "hot_zones_cold"]
    attr_cols = []
    for ak in ATTR_ORDER:
        attr_cols += [f"attr_{ak}", f"attr_{ak}_delta"]
    wide_fields = base_cols + cat_cols + badge_cols + hz_cols + attr_cols

    wide_rows, attr_rows, cat_rows, badge_rows, hz_rows = [], [], [], [], []
    for r in players:
        hzc = {"hot": 0, "neutral": 0, "cold": 0}
        if r.get("hot_zones"):
            for st in r["hot_zones"].values():
                if st in hzc:
                    hzc[st] += 1
        bc = r.get("badge_counts") or {}
        total_b = bc.get("total") if bc else None
        if total_b is None and r.get("badges"):
            total_b = len(r["badges"])
        wrow = {
            "key": r["key"], "url": r["url"], "site_player_id": r.get("site_player_id"), "name": r["name"],
            "league": r.get("league"), "page_type": r.get("page_type"), "version_label": r.get("version_label"),
            "team_name": r.get("team_name"), "team_slug": r.get("team_slug"), "nationality": r.get("nationality"),
            "jersey": r.get("jersey"), "positions": "|".join(r.get("positions") or []), "archetype": r.get("archetype"),
            "height_display": r.get("height_display"), "height_cm": r.get("height_cm"), "weight_display": r.get("weight_display"),
            "weight_lbs": r.get("weight_lbs"), "weight_kg": r.get("weight_kg"), "wingspan_display": r.get("wingspan_display"),
            "wingspan_cm": r.get("wingspan_cm"), "years_in_league": r.get("years_in_league"),
            "years_in_league_label": r.get("years_in_league_label"), "birthdate": r.get("birthdate"),
            "birthdate_iso": r.get("birthdate_iso"), "hometown": r.get("hometown"), "prior_to": r.get("prior_to"),
            "overall": r.get("overall"), "rating_available": 1 if r.get("rating_available") else 0,
            "overall_delta": r.get("overall_delta"),
            "badges_total": total_b, "badges_legendary": bc.get("legendary"), "badges_hall_of_fame": bc.get("hall_of_fame"),
            "badges_gold": bc.get("gold"), "badges_silver": bc.get("silver"), "badges_bronze": bc.get("bronze"),
            "hot_zones_hot": hzc["hot"] if r.get("hot_zones") else None,
            "hot_zones_neutral": hzc["neutral"] if r.get("hot_zones") else None,
            "hot_zones_cold": hzc["cold"] if r.get("hot_zones") else None,
        }
        cats = r.get("categories") or {}
        for i, ck in enumerate(CATEGORY_ORDER):
            c = cats.get(ck) or {}
            wrow[f"{ck}_grade"] = c.get("grade")
            wrow[f"{ck}_grade_numeric"] = c.get("grade_numeric")
            wrow[f"{ck}_delta"] = c.get("delta")
            if ck in cats:
                cat_rows.append({
                    "player_key": r["key"], "player_name": r["name"], "league": r.get("league"), "page_type": r.get("page_type"),
                    "team_name": r.get("team_name"), "overall": r.get("overall"), "category_order": i + 1,
                    "category_key": ck, "category": c.get("category") or CATEGORY_LABELS[ck],
                    "grade_text": c.get("grade"), "grade_numeric": c.get("grade_numeric"), "delta": c.get("delta"),
                })
        attrs = r.get("attributes") or {}
        for i, ak in enumerate(ATTR_ORDER):
            a = attrs.get(ak)
            if a is None:
                wrow[f"attr_{ak}"] = None
                wrow[f"attr_{ak}_delta"] = None
                continue
            wrow[f"attr_{ak}"] = a.get("value")
            wrow[f"attr_{ak}_delta"] = a.get("delta")
            attr_rows.append({
                "player_key": r["key"], "player_name": r["name"], "league": r.get("league"), "page_type": r.get("page_type"),
                "team_name": r.get("team_name"), "overall": r.get("overall"), "attr_order": i + 1, "attribute_key": ak,
                "attribute": a.get("label") or ATTR_LABELS.get(ak), "category": a.get("category"), "value": a.get("value"), "delta": a.get("delta"),
            })
        # any attributes outside the canonical 35 (should be none)
        for ak, a in attrs.items():
            if ak not in ATTR_ORDER:
                attr_rows.append({
                    "player_key": r["key"], "player_name": r["name"], "league": r.get("league"), "page_type": r.get("page_type"),
                    "team_name": r.get("team_name"), "overall": r.get("overall"), "attr_order": len(ATTR_ORDER) + 1, "attribute_key": ak,
                    "attribute": a.get("label") or ak, "category": a.get("category"), "value": a.get("value"), "delta": a.get("delta"),
                })
        for i, b in enumerate(r.get("badges") or []):
            badge_rows.append({
                "player_key": r["key"], "player_name": r["name"], "league": r.get("league"), "page_type": r.get("page_type"),
                "team_name": r.get("team_name"), "badge_order": i + 1, "badge_name": b.get("name"), "category": b.get("category"),
                "tier": b.get("tier"), "description": b.get("description"),
            })
        hzs = r.get("hot_zones") or {}
        for i, (zone, status) in enumerate(hzs.items()):
            hz_rows.append({
                "player_key": r["key"], "player_name": r["name"], "league": r.get("league"), "page_type": r.get("page_type"),
                "team_name": r.get("team_name"), "zone_order": i + 1, "zone": zone, "status": status,
            })
        wide_rows.append(wrow)

    write_csv("players.csv", wide_fields, wide_rows)
    write_csv("attributes.csv", ["player_key", "player_name", "league", "page_type", "team_name", "overall", "attr_order", "attribute_key", "attribute", "category", "value", "delta"], attr_rows)
    write_csv("category_ratings.csv", ["player_key", "player_name", "league", "page_type", "team_name", "overall", "category_order", "category_key", "category", "grade_text", "grade_numeric", "delta"], cat_rows)
    write_csv("badges.csv", ["player_key", "player_name", "league", "page_type", "team_name", "badge_order", "badge_name", "category", "tier", "description"], badge_rows)
    write_csv("hotzones.csv", ["player_key", "player_name", "league", "page_type", "team_name", "zone_order", "zone", "status"], hz_rows)
    write_csv("teams.csv", ["key", "slug", "url", "name", "title", "league", "team_type", "roster_count", "best_overall"], teams)
    roster_rows = []
    for r in rosters:
        roster_rows.append({
            "team_key": r["team_key"], "team_slug": r["team_slug"], "team_name": r["team_name"], "team_type": r["team_type"],
            "league": r["league"], "rank": r["rank"], "player_name": r["player_name"], "player_url": r["player_url"],
            "player_key": r["player_key"], "positions": "|".join(r.get("positions") or []), "height": r.get("height"),
            "archetype": r.get("archetype"), "badge_count_on_roster": r.get("badge_count_on_roster"),
            "honors": "|".join(r.get("honors") or []), "overall": r.get("overall"), "three_point": r.get("three_point"),
            "driving_dunk": r.get("driving_dunk"),
        })
    write_csv("team_rosters.csv", ["team_key", "team_slug", "team_name", "team_type", "league", "rank", "player_name", "player_url", "player_key", "positions", "height", "archetype", "badge_count_on_roster", "honors", "overall", "three_point", "driving_dunk"], roster_rows)

    # ---------------- SQLite ----------------
    db_path = DATA / "nba2k27.sqlite"
    if db_path.exists():
        db_path.unlink()
    con = sqlite3.connect(str(db_path))
    con.executescript("""
    PRAGMA foreign_keys = ON;
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE teams (
        key TEXT PRIMARY KEY, slug TEXT NOT NULL, url TEXT NOT NULL UNIQUE, name TEXT, title TEXT,
        league TEXT NOT NULL, team_type TEXT NOT NULL, roster_count INTEGER, best_overall INTEGER
    );
    CREATE TABLE players (
        key TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, site_player_id INTEGER, name TEXT NOT NULL, title TEXT,
        league TEXT NOT NULL, page_type TEXT NOT NULL, version_label TEXT, team_name TEXT, team_slug TEXT,
        nationality TEXT, jersey TEXT, positions TEXT, archetype TEXT,
        height_display TEXT, height_cm INTEGER, weight_display TEXT, weight_lbs INTEGER, weight_kg INTEGER,
        wingspan_display TEXT, wingspan_cm INTEGER, years_in_league INTEGER, years_in_league_label TEXT,
        birthdate TEXT, birthdate_iso TEXT, hometown TEXT, prior_to TEXT,
        overall INTEGER, rating_available INTEGER NOT NULL, overall_delta INTEGER,
        badges_total INTEGER, badges_legendary INTEGER, badges_hall_of_fame INTEGER,
        badges_gold INTEGER, badges_silver INTEGER, badges_bronze INTEGER,
        has_hot_zones INTEGER NOT NULL, hot_zones_hot INTEGER, hot_zones_neutral INTEGER, hot_zones_cold INTEGER,
        extra_json TEXT
    );
    CREATE TABLE team_rosters (
        team_key TEXT NOT NULL REFERENCES teams(key), player_key TEXT NOT NULL, player_name TEXT, player_url TEXT,
        rank INTEGER, positions TEXT, height TEXT, archetype TEXT, badge_count_on_roster INTEGER, honors TEXT,
        overall INTEGER, three_point INTEGER, driving_dunk INTEGER, roster_attributes_json TEXT,
        PRIMARY KEY (team_key, player_key)
    );
    CREATE TABLE player_category_ratings (
        player_key TEXT NOT NULL REFERENCES players(key), category_order INTEGER NOT NULL, category_key TEXT NOT NULL,
        category TEXT, grade_text TEXT, grade_numeric INTEGER, delta INTEGER,
        PRIMARY KEY (player_key, category_key)
    );
    CREATE TABLE player_attributes (
        player_key TEXT NOT NULL REFERENCES players(key), attr_order INTEGER NOT NULL, attribute_key TEXT NOT NULL,
        attribute TEXT, category TEXT, value INTEGER, delta INTEGER,
        PRIMARY KEY (player_key, attribute_key)
    );
    CREATE TABLE player_badges (
        player_key TEXT NOT NULL REFERENCES players(key), badge_order INTEGER NOT NULL, name TEXT NOT NULL,
        category TEXT, tier TEXT, description TEXT,
        PRIMARY KEY (player_key, badge_order)
    );
    CREATE TABLE player_hot_zones (
        player_key TEXT NOT NULL REFERENCES players(key), zone_order INTEGER NOT NULL, zone TEXT NOT NULL, status TEXT,
        PRIMARY KEY (player_key, zone)
    );
    """)
    con.executemany("INSERT INTO teams VALUES (?,?,?,?,?,?,?,?,?)",
                    [(t["key"], t["slug"], t["url"], t["name"], t["title"], t["league"], t["team_type"], t["roster_count"], t["best_overall"]) for t in teams])

    p_sql = "INSERT INTO players VALUES (" + ",".join(["?"] * 41) + ")"
    p_rows = []
    for r in players:
        hzc = {"hot": 0, "neutral": 0, "cold": 0}
        if r.get("hot_zones"):
            for st in r["hot_zones"].values():
                if st in hzc:
                    hzc[st] += 1
        bc = r.get("badge_counts") or {}
        total_b = bc.get("total") if bc else None
        if total_b is None and r.get("badges"):
            total_b = len(r["badges"])
        p_rows.append((
            r["key"], r["url"], r.get("site_player_id"), r["name"], r.get("title"), r.get("league"), r.get("page_type"),
            r.get("version_label"), r.get("team_name"), r.get("team_slug"), r.get("nationality"), r.get("jersey"),
            jdump(r.get("positions") or []), r.get("archetype"), r.get("height_display"), r.get("height_cm"),
            r.get("weight_display"), r.get("weight_lbs"), r.get("weight_kg"), r.get("wingspan_display"), r.get("wingspan_cm"),
            r.get("years_in_league"), r.get("years_in_league_label"), r.get("birthdate"), r.get("birthdate_iso"),
            r.get("hometown"), r.get("prior_to"), r.get("overall"), 1 if r.get("rating_available") else 0, r.get("overall_delta"),
            total_b, bc.get("legendary"), bc.get("hall_of_fame"), bc.get("gold"), bc.get("silver"), bc.get("bronze"),
            1 if r.get("hot_zones") else 0,
            hzc["hot"] if r.get("hot_zones") else None, hzc["neutral"] if r.get("hot_zones") else None, hzc["cold"] if r.get("hot_zones") else None,
            jdump(r["extra_bio"]) if r.get("extra_bio") else None,
        ))
    con.executemany(p_sql, p_rows)

    con.executemany("INSERT INTO team_rosters VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
        (r["team_key"], r["player_key"], r["player_name"], r["player_url"], r.get("rank"), jdump(r.get("positions") or []),
         r.get("height"), r.get("archetype"), r.get("badge_count_on_roster"), jdump(r.get("honors") or []), r.get("overall"),
         r.get("three_point"), r.get("driving_dunk"), jdump(r.get("roster_attributes") or {}))
        for r in rosters
    ])
    # category rows from CSV-style cat_rows are ordered per player; convert per-record to recover category_key etc.
    con.executemany("INSERT INTO player_category_ratings VALUES (?,?,?,?,?,?,?)", [
        (c["player_key"], c["category_order"], c["category_key"], c["category"], c["grade_text"], c["grade_numeric"], c["delta"]) for c in cat_rows
    ])
    con.executemany("INSERT INTO player_attributes VALUES (?,?,?,?,?,?,?)", [
        (a["player_key"], a["attr_order"], a["attribute_key"], a["attribute"], a["category"], a["value"], a["delta"]) for a in attr_rows
    ])
    con.executemany("INSERT INTO player_badges VALUES (?,?,?,?,?,?)", [
        (b["player_key"], b["badge_order"], b["badge_name"], b["category"], b["tier"], b["description"]) for b in badge_rows
    ])
    con.executemany("INSERT INTO player_hot_zones VALUES (?,?,?,?)", [
        (h["player_key"], h["zone_order"], h["zone"], h["status"]) for h in hz_rows
    ])
    con.executescript("""
    CREATE INDEX idx_players_name ON players(name);
    CREATE INDEX idx_players_team ON players(team_slug);
    CREATE INDEX idx_players_type ON players(league, page_type);
    CREATE INDEX idx_attrs_key ON player_attributes(attribute_key);
    CREATE INDEX idx_badges_name ON player_badges(name);
    CREATE INDEX idx_badges_tier ON player_badges(tier);
    CREATE INDEX idx_rosters_player ON team_rosters(player_key);
    CREATE INDEX idx_rosters_team ON team_rosters(team_key);
    """)
    meta = {
        "source": "https://www.2kratings.com/",
        "game": "NBA 2K27",
        "scope": "NBA 2K27 only: all NBA league player version pages (current, free agents, G League, FIBA/All-Star rosters, All-Time, Classic, All-Decade). WNBA excluded at user request.",
        "excluded": "WNBA (entire league); rating history over the years; other-version relations; teammates relation",
        "built_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "players": str(len(players)), "teams": str(len(teams)), "team_rosters": str(len(rosters)),
        "attributes_rows": str(len(attr_rows)), "badges_rows": str(len(badge_rows)), "hotzones_rows": str(len(hz_rows)),
        "schema_version": "1.0",
    }
    con.executemany("INSERT INTO meta VALUES (?,?)", list(meta.items()))
    con.commit()
    # integrity + compact
    chk = con.execute("PRAGMA integrity_check").fetchone()[0]
    con.execute("PRAGMA optimize")
    con.commit()
    con.close()
    print("players", len(players), "teams", len(teams), "rosters", len(rosters))
    print("rows: attributes", len(attr_rows), "categories", len(cat_rows), "badges", len(badge_rows), "hotzones", len(hz_rows))
    print("sqlite integrity:", chk)
    for f in sorted(CSV_DIR.glob("*.csv")):
        print(" csv", f.name, f.stat().st_size)


if __name__ == "__main__":
    main()
