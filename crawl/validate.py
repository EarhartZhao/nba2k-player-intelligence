#!/usr/bin/env python3
"""Independent validation of parsed dataset + SQLite export."""
import json
import re
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
STATE = ROOT / ".state"

ATTR_ORDER = [
    "three_point_shot", "mid_range_shot", "close_shot", "free_throw", "offensive_consistency", "shot_iq",
    "speed", "strength", "agility", "vertical", "hustle", "stamina", "overall_durability",
    "layup", "driving_dunk", "standing_dunk", "post_hook", "post_fade", "post_control", "draw_foul", "hands",
    "ball_handle", "speed_with_ball", "pass_accuracy", "pass_vision", "pass_iq",
    "block", "steal", "pass_perception", "interior_defense", "perimeter_defense", "defensive_consistency", "help_defense_iq",
    "defensive_rebound", "offensive_rebound",
]
CATEGORY_KEYS = ["outside_scoring", "athleticism", "inside_scoring", "playmaking", "defense", "rebounding", "intangibles", "potential", "total_attributes"]
ROSTER_TO_ATTR = {
    "shot-3pt": "three_point_shot", "mid-range-shot": "mid_range_shot", "close-shot": "close_shot", "free-throw": "free_throw",
    "offensive-consistency": "offensive_consistency", "shot-iq": "shot_iq", "layup": "layup", "driving-dunk": "driving_dunk",
    "standing-dunk": "standing_dunk", "post-hook": "post_hook", "post-fade": "post_fade", "post-control": "post_control",
    "draw-foul": "draw_foul", "hands": "hands", "speed": "speed", "strength": "strength", "agility": "agility", "vertical": "vertical",
    "hustle": "hustle", "stamina": "stamina", "overall-durability": "overall_durability", "ball-handle": "ball_handle",
    "speed-with-ball": "speed_with_ball", "pass-accuracy": "pass_accuracy", "pass-vision": "pass_vision", "pass-iq": "pass_iq",
    "block": "block", "steal": "steal", "pass-perception": "pass_perception", "interior-defense": "interior_defense",
    "perimeter-defense": "perimeter_defense", "defensive-consistency": "defensive_consistency", "help-defense-iq": "help_defense_iq",
    "defensive-rebound": "defensive_rebound", "offensive-rebound": "offensive_rebound",
}


def load_jsonl(p):
    return [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]


def main():
    players = load_jsonl(DATA / "players.jsonl")
    teams = load_jsonl(DATA / "teams.jsonl")
    rosters = load_jsonl(DATA / "team_rosters.jsonl")
    queue = load_jsonl(STATE / "player_queue.jsonl")
    report = {"checks": {}, "errors": [], "warnings": []}
    checks = report["checks"]
    errors = report["errors"]
    warnings = report["warnings"]

    def err(cat, msg, sample=None):
        errors.append({"check": cat, "msg": msg, "sample": sample[:8] if isinstance(sample, list) else sample})

    def warn(cat, msg, sample=None):
        warnings.append({"check": cat, "msg": msg, "sample": sample[:8] if isinstance(sample, list) else sample})

    # ---------- coverage ----------
    qkeys = [r["key"] for r in queue]
    pkeys = [r["key"] for r in players]
    missing = sorted(set(qkeys) - set(pkeys))
    extra = sorted(set(pkeys) - set(qkeys))
    checks["queue_count"] = len(qkeys)
    checks["parsed_count"] = len(players)
    checks["unique_parsed_keys"] = len(set(pkeys))
    checks["missing_from_parse"] = len(missing)
    checks["extra_in_parse"] = len(extra)
    if missing:
        err("coverage", f"{len(missing)} queue pages missing from players.jsonl", missing)
    if extra:
        err("coverage", f"{len(extra)} parsed pages not in queue", extra)
    if len(set(pkeys)) != len(pkeys):
        err("coverage", "duplicate player keys")

    status_rows = load_jsonl(STATE / "player_status.jsonl")
    status_latest = {}
    for r in status_rows:
        status_latest[r["key"]] = r
    ok_keys = {k for k, r in status_latest.items() if r.get("status") == "ok"}
    failed_keys = sorted(k for k, r in status_latest.items() if r.get("status") != "ok")
    checks["crawl_ok"] = len(ok_keys & set(qkeys))
    checks["crawl_failed"] = len(failed_keys)
    checks["crawl_failed_sample"] = failed_keys[:20]
    if failed_keys:
        err("crawl", f"{len(failed_keys)} pages failed to crawl", failed_keys)
    raw_missing = [k for k in qkeys if not (ROOT / "raw" / "html" / (k + ".html.gz")).exists()]
    checks["raw_missing"] = len(raw_missing)
    if raw_missing:
        err("coverage", "raw HTML missing for some queue keys", raw_missing)

    # sitemap seeds all present
    seeds = load_jsonl(STATE / "player_queue_seed.jsonl")
    seed_missing = [r["key"] for r in seeds if r["key"] not in set(pkeys)]
    checks["sitemap_seed_count"] = len(seeds)
    checks["sitemap_missing_from_parsed"] = len(seed_missing)
    if seed_missing:
        err("coverage", "sitemap player pages missing from dataset", seed_missing)

    # ---------- title / type ----------
    bad_titles = [r["key"] for r in players if "NBA 2K27" not in (r.get("title") or "")]
    checks["title_without_nba_2k27"] = len(bad_titles)
    if bad_titles:
        err("title", "titles not containing NBA 2K27", bad_titles)
    checks["league_counts"] = dict(Counter(r.get("league") for r in players))
    checks["page_type_counts"] = dict(Counter(r.get("page_type") for r in players))
    other_type = [r["key"] for r in players if r.get("page_type") == "other"]
    checks["unclassified_page_type"] = len(other_type)
    if other_type:
        err("page_type", "unclassified page_type=other", other_type)
    unexpected_label = sorted({r.get("version_label") for r in players if r.get("page_type") == "other"})
    checks["other_version_labels"] = unexpected_label[:20]
    empty_names = [r["key"] for r in players if not r.get("name")]
    if empty_names:
        err("basic", "empty player name", empty_names)

    # ---------- ratings / attributes ----------
    unavailable = [r["key"] for r in players if not r.get("rating_available")]
    checks["rating_unavailable_count"] = len(unavailable)
    checks["rating_unavailable_by_type"] = dict(Counter(r["page_type"] for r in players if not r.get("rating_available")))
    checks["rating_unavailable_sample"] = unavailable[:8]
    available = [r for r in players if r.get("rating_available")]
    if any(r.get("overall") is None for r in available):
        err("ratings", "rating_available true but overall null")
    # overall range
    bad_overall = [r["key"] for r in available if not (0 <= r.get("overall", -1) <= 99)]
    if bad_overall:
        err("ratings", "overall outside 0..99", bad_overall)
    attr_count_dist = Counter(len(r.get("attributes") or {}) for r in available)
    checks["available_attr_key_count_distribution"] = dict(attr_count_dist)
    if any(len(r.get("attributes") or {}) != 35 for r in available):
        err("attributes", "rating-available page does not have exactly 35 attribute keys", [r["key"] for r in available if len(r.get("attributes") or {}) != 35])
    attr_nonnull_hist = Counter(sum(1 for a in (r.get("attributes") or {}).values() if a.get("value") is not None) for r in available)
    checks["available_attr_nonnull_histogram"] = dict(attr_nonnull_hist)
    unavailable_partial = [r["key"] for r in players if not r.get("rating_available") and any(a.get("value") is not None for a in (r.get("attributes") or {}).values())]
    checks["unavailable_pages_with_partial_values"] = len(unavailable_partial)
    checks["unavailable_pages_with_partial_values_sample"] = unavailable_partial[:8]
    # 4 pages publish overall "--" while still exposing some numeric attributes; keep them as-is (documented).
    # value ranges
    out_of_range = []
    label_by_key = defaultdict(set)
    for r in players:
        for ak, a in (r.get("attributes") or {}).items():
            label_by_key[ak].add(a.get("label"))
            if a.get("value") is not None and not (0 <= a["value"] <= 99):
                out_of_range.append({"key": r["key"], "attr": ak, "value": a["value"]})
    checks["attr_values_outside_0_99"] = len(out_of_range)
    if out_of_range:
        err("attributes", "attribute values outside 0..99", out_of_range)
    inconsistent_labels = {k: sorted(x for x in v if x) for k, v in label_by_key.items() if len(v) > 1}
    checks["attribute_keys_with_inconsistent_labels"] = len(inconsistent_labels)
    if inconsistent_labels:
        err("attributes", "attribute label differs for same key", list(inconsistent_labels.items())[:5])
    missing_attr_keys = sorted(set(ATTR_ORDER) - set(label_by_key))
    checks["canonical_attr_keys_never_seen"] = missing_attr_keys
    if missing_attr_keys:
        err("attributes", "some canonical attribute keys never appeared", missing_attr_keys)
    unexpected_attr_keys = sorted(set(label_by_key) - set(ATTR_ORDER))
    checks["unexpected_attr_keys"] = unexpected_attr_keys
    checks["attr_delta_histogram"] = dict(Counter("null" if a.get("delta") is None else ("pos" if a["delta"] > 0 else "neg" if a["delta"] < 0 else "zero") for r in players for a in (r.get("attributes") or {}).values()))
    # category checks
    cat_count_dist = Counter(len(r.get("categories") or {}) for r in available)
    checks["available_category_count_distribution"] = dict(cat_count_dist)
    if any(len(r.get("categories") or {}) < 8 for r in available):
        warn("ratings", "some rating-available pages have fewer than 8 category rows", [r["key"] for r in available if len(r.get("categories") or {}) < 8][:20])
    potential_texts = Counter((r.get("categories") or {}).get("potential", {}).get("grade") for r in players if (r.get("categories") or {}).get("potential"))
    checks["potential_grade_values"] = dict(potential_texts)
    checks["overall_delta_distribution"] = dict(Counter("null" if r.get("overall_delta") is None else str(r["overall_delta"]) for r in players))
    bad_cat_numeric = []
    for r in players:
        for ck, c in (r.get("categories") or {}).items():
            g = c.get("grade_numeric")
            if g is not None:
                if ck == "total_attributes":
                    # A few rating-unavailable cards publish a partial total (e.g. 392).
                    if not (0 <= g <= 4500):
                        bad_cat_numeric.append({"key": r["key"], "cat": ck, "grade": c.get("grade")})
                elif ck != "potential" and not (0 <= g <= 99):
                    bad_cat_numeric.append({"key": r["key"], "cat": ck, "grade": c.get("grade")})
    checks["category_numeric_out_of_expected_range"] = len(bad_cat_numeric)
    if bad_cat_numeric:
        err("ratings", "category numeric grade outside expected range", bad_cat_numeric)

    # ---------- badges ----------
    bm_total, bm_tier = [], []
    badges_total_rows = 0
    tier_counter = Counter()
    seen_tiers = Counter()
    for r in players:
        badges = r.get("badges") or []
        badges_total_rows += len(badges)
        for b in badges:
            seen_tiers[b.get("tier")] += 1
            if not b.get("name") or not b.get("category") or not b.get("description"):
                err("badges", "badge missing name/category/description", [{"key": r["key"], "badge": b.get("name")}])
        bc = r.get("badge_counts")
        if bc is not None:
            if bc.get("total") is not None and len(badges) != bc["total"]:
                bm_total.append({"key": r["key"], "list": len(badges), "summary": bc["total"]})
            by_tier = Counter(b.get("tier") for b in badges)
            for tk in ("legendary", "hall_of_fame", "gold", "silver", "bronze"):
                if bc.get(tk) is not None and by_tier.get(tk, 0) != bc[tk]:
                    bm_tier.append({"key": r["key"], "tier": tk, "list": by_tier.get(tk, 0), "summary": bc[tk]})
        elif badges:
            err("badges", "badge list without summary counts", [r["key"]])
    checks["badge_rows"] = badges_total_rows
    checks["players_with_badges"] = sum(1 for r in players if r.get("badges"))
    checks["badge_tier_distribution"] = dict(seen_tiers)
    checks["badge_total_mismatches"] = len(bm_total)
    checks["badge_tier_mismatches"] = len(bm_tier)
    checks["badge_total_mismatch_sample"] = bm_total[:8]
    checks["badge_tier_mismatch_sample"] = bm_tier[:8]
    if bm_total:
        err("badges", f"{len(bm_total)} pages where badge list length != summary total", bm_total)
    if bm_tier:
        err("badges", f"{len(bm_tier)} page/tier count mismatches vs summary", bm_tier)
    checks["unknown_badge_tiers"] = sorted(t for t in seen_tiers if t not in {"legendary", "hall_of_fame", "gold", "silver", "bronze"})
    if checks["unknown_badge_tiers"]:
        warn("badges", "unknown badge tiers found", checks["unknown_badge_tiers"])
    checks["duplicate_badge_name_kept_pairs"] = sum(1 for r in players for name, c in Counter(b.get("name") for b in (r.get("badges") or [])).items() if c > 1)

    # ---------- hot zones ----------
    hz_pages = [r for r in players if r.get("hot_zones") is not None]
    hz_bad_len, hz_bad_status = [], []
    zone_status = Counter()
    for r in hz_pages:
        hz = r["hot_zones"]
        if len(hz) != 14:
            hz_bad_len.append({"key": r["key"], "zones": len(hz)})
        for z, st in hz.items():
            zone_status[(z, st)] += 1
            if st not in ("hot", "neutral", "cold"):
                hz_bad_status.append({"key": r["key"], "zone": z, "status": st})
    checks["hotzone_pages"] = len(hz_pages)
    checks["hotzone_pages_by_type"] = dict(Counter(r["page_type"] for r in hz_pages))
    checks["hotzone_bad_length"] = len(hz_bad_len)
    checks["hotzone_bad_status"] = len(hz_bad_status)
    checks["hotzone_status_totals"] = dict(Counter(st for r in hz_pages for st in r["hot_zones"].values()))
    if hz_bad_len:
        err("hotzones", "hot zone pages not equal 14 zones", hz_bad_len)
    if hz_bad_status:
        err("hotzones", "invalid hot zone status", hz_bad_status)
    # null hot zones by type is informative
    checks["no_hotzone_pages_by_type"] = dict(Counter(r["page_type"] for r in players if r.get("hot_zones") is None))

    # ---------- scope exclusions ----------
    forbidden_keys = {"rating_history", "other_versions", "teammates", "versions", "history"}
    leaked = [r["key"] for r in players if forbidden_keys & set(r.keys())]
    checks["excluded_fields_present"] = len(leaked)
    if leaked:
        err("scope", "excluded relation/history fields present in parsed records", leaked)
    # ---------- identity / bio ----------
    checks["site_player_id_null"] = sum(1 for r in players if r.get("site_player_id") is None)
    ids = Counter(r["site_player_id"] for r in players if r.get("site_player_id") is not None)
    dup_ids = [(i, c) for i, c in ids.items() if c > 1]
    checks["duplicate_site_player_ids"] = len(dup_ids)
    checks["duplicate_site_player_ids_sample"] = dup_ids[:8]
    if dup_ids:
        warn("identity", "same site_player_id used by multiple version pages", dup_ids)
    checks["missing_fields_by_type"] = {}
    for pt in sorted(set(r["page_type"] for r in players)):
        rs = [r for r in players if r["page_type"] == pt]
        checks["missing_fields_by_type"][pt] = {
            "n": len(rs),
            "archetype_null": sum(1 for r in rs if r.get("archetype") is None),
            "birthdate_null": sum(1 for r in rs if r.get("birthdate") is None),
            "hometown_null": sum(1 for r in rs if r.get("hometown") is None),
            "years_in_league_null": sum(1 for r in rs if r.get("years_in_league") is None),
            "rating_unavailable": sum(1 for r in rs if not r.get("rating_available")),
            "with_hotzones": sum(1 for r in rs if r.get("hot_zones") is not None),
            "with_badges": sum(1 for r in rs if r.get("badges")),
        }
    positions_counter = Counter(p for r in players for p in (r.get("positions") or []))
    checks["positions_distribution"] = dict(positions_counter)
    checks["birthdate_iso_unparsed_but_raw_present"] = sum(1 for r in players if r.get("birthdate") and not r.get("birthdate_iso"))

    # ---------- team rosters + cross check ----------
    checks["teams_count"] = len(teams)
    checks["team_types"] = dict(Counter(t["team_type"] for t in teams))
    checks["team_roster_rows"] = len(rosters)
    checks["team_rosters_unique_players"] = len({r["player_key"] for r in rosters})
    checks["team_rosters_missing_player_pages"] = len([r for r in rosters if r["player_key"] not in set(pkeys)])
    if checks["team_rosters_missing_player_pages"]:
        err("team_rosters", "roster row points to player page not in dataset", [r["player_key"] for r in rosters if r["player_key"] not in set(pkeys)])
    roster_pk_dupes = [k for k, c in Counter((r["team_key"], r["player_key"]) for r in rosters).items() if c > 1]
    checks["team_rosters_duplicate_pk"] = len(roster_pk_dupes)
    if roster_pk_dupes:
        err("team_rosters", "duplicate (team,player) roster rows", roster_pk_dupes)
    empty_rosters = [t["key"] for t in teams if t["roster_count"] == 0]
    checks["empty_roster_teams"] = len(empty_rosters)
    if empty_rosters:
        warn("team_rosters", "teams with zero parsed roster rows", empty_rosters)

    by_key = {r["key"]: r for r in players}
    cross = {"overall": [0, 0, []], "three_point": [0, 0, []], "driving_dunk": [0, 0, []], "attributes": [0, 0, []], "potential": [0, 0, []], "intangibles": [0, 0, []]}

    def cmp_slot(slot, roster_row, expected, actual):
        if expected is None or actual is None:
            return
        if str(expected) == str(actual):
            cross[slot][0] += 1
        else:
            cross[slot][1] += 1
            if len(cross[slot][2]) < 15:
                cross[slot][2].append({"team": roster_row["team_slug"], "player": roster_row["player_name"], "player_key": roster_row["player_key"], "team_sheet": expected, "player_page": actual})

    for rr in rosters:
        rec = by_key.get(rr["player_key"])
        if rec is None:
            continue
        if not rec.get("rating_available"):
            continue
        attrs = rec.get("attributes") or {}
        cmp_slot("overall", rr, rr.get("overall"), rec.get("overall"))
        cmp_slot("three_point", rr, rr.get("three_point"), (attrs.get("three_point_shot") or {}).get("value"))
        cmp_slot("driving_dunk", rr, rr.get("driving_dunk"), (attrs.get("driving_dunk") or {}).get("value"))
        for rk, ak in ROSTER_TO_ATTR.items():
            raw = (rr.get("roster_attributes") or {}).get(rk)
            if raw is None:
                continue
            try:
                expected = int(raw)
            except ValueError:
                continue
            actual = (attrs.get(ak) or {}).get("value")
            cmp_slot("attributes", rr, expected, actual)
        if "potential" in (rr.get("roster_attributes") or {}):
            cmp_slot("potential", rr, rr["roster_attributes"]["potential"], (rec.get("categories") or {}).get("potential", {}).get("grade"))
        if "intangibles" in (rr.get("roster_attributes") or {}):
            try:
                exp_i = int(rr["roster_attributes"]["intangibles"])
            except ValueError:
                exp_i = None
            cmp_slot("intangibles", rr, exp_i, (rec.get("categories") or {}).get("intangibles", {}).get("grade_numeric"))
    checks["team_roster_vs_player_page"] = {
        slot: {"match": v[0], "mismatch": v[1], "mismatch_sample": v[2]} for slot, v in cross.items()
    }
    for slot, v in cross.items():
        if v[1] > 0:
            warn("cross_check", f"{slot}: {v[1]} mismatches between team roster sheet and player page", v[2])

    # ---------- teams typology sanity ----------
    # NBA-only scope (WNBA removed at user request)
    expected_counts = {"classic": 66, "all_time": 30, "all_decade": 6, "current": 30, "g_league": 30, "all_star": 2, "fiba": 1, "free_agency": 1}
    checks["team_types_match_expected"] = dict(Counter(t["team_type"] for t in teams)) == expected_counts
    if not checks["team_types_match_expected"]:
        err("teams", "team type counts differ from expected index sizes", dict(Counter(t["team_type"] for t in teams)))
    checks["teams_unique_keys"] = len({t["key"] for t in teams})
    if checks["teams_unique_keys"] != len(teams):
        err("teams", "duplicate team keys")

    # ---------- parse_report sanity ----------
    pr = json.loads((STATE / "parse_report.json").read_text(encoding="utf-8"))
    checks["parse_report_errors"] = pr.get("errors", {}).get("count", 0)
    if checks["parse_report_errors"]:
        err("parse", "parse errors in parse_report.json", pr.get("errors", {}).get("sample"))

    # ---------- SQLite ----------
    db = DATA / "nba2k27.sqlite"
    db_checks = {}
    if db.exists():
        con = sqlite3.connect(str(db))
        db_checks["integrity_check"] = con.execute("PRAGMA integrity_check").fetchone()[0]
        db_checks["foreign_key_violations"] = len(con.execute("PRAGMA foreign_key_check").fetchall())
        for table in ["players", "teams", "team_rosters", "player_attributes", "player_category_ratings", "player_badges", "player_hot_zones"]:
            db_checks[f"count_{table}"] = con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        # expected counts
        exp_attrs = sum(len(r.get("attributes") or {}) for r in players)
        exp_cats = sum(len(r.get("categories") or {}) for r in players)
        exp_badges = sum(len(r.get("badges") or []) for r in players)
        exp_hz = sum(len(r.get("hot_zones") or {}) for r in players)
        db_checks["expected_counts"] = {"players": len(players), "teams": len(teams), "team_rosters": len(rosters), "player_attributes": exp_attrs, "player_category_ratings": exp_cats, "player_badges": exp_badges, "player_hot_zones": exp_hz}
        for k, expected in [("players", len(players)), ("teams", len(teams)), ("team_rosters", len(rosters)), ("player_attributes", exp_attrs), ("player_category_ratings", exp_cats), ("player_badges", exp_badges), ("player_hot_zones", exp_hz)]:
            if db_checks[f"count_{k}"] != expected:
                err("sqlite", f"row count mismatch for {k}: db={db_checks[f'count_{k}']} jsonl={expected}")
        if db_checks["integrity_check"] != "ok":
            err("sqlite", "integrity_check failed", db_checks["integrity_check"])
        if db_checks["foreign_key_violations"]:
            err("sqlite", "foreign_key_check reported violations", db_checks["foreign_key_violations"])
        # round-trip a couple of fields via SQL
        db_checks["sample_player"] = con.execute("SELECT name, overall, team_name, badges_total FROM players WHERE key='jayson-tatum'").fetchone()
        db_checks["sample_top10"] = con.execute("SELECT name, overall FROM players WHERE league='NBA' AND page_type='current' AND overall IS NOT NULL ORDER BY overall DESC, name LIMIT 10").fetchall()
        con.close()
        report["sqlite"] = db_checks
        if db_checks["sample_player"] is None or db_checks["sample_player"][1] != 95:
            warn("sqlite", "unexpected sample query result for jayson-tatum", db_checks["sample_player"])
    else:
        warn("sqlite", "data/nba2k27.sqlite not found at validation time")

    report["summary"] = {
        "players": len(players), "teams": len(teams), "roster_rows": len(rosters),
        "errors": len(errors), "warnings": len(warnings),
    }
    (STATE / "validation_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    # print concise console summary
    print("== validation summary ==")
    print(json.dumps(report["summary"], ensure_ascii=False))
    print("queue", checks["queue_count"], "parsed", checks["parsed_count"], "crawl_ok", checks["crawl_ok"], "crawl_failed", checks["crawl_failed"])
    print("league_counts", checks["league_counts"])
    print("page_type_counts", checks["page_type_counts"])
    print("rating_unavailable", checks["rating_unavailable_count"], checks["rating_unavailable_by_type"])
    print("available attr key count dist", checks["available_attr_key_count_distribution"], "nonnull hist", checks["available_attr_nonnull_histogram"])
    print("category count dist", checks["available_category_count_distribution"], "potential values", checks["potential_grade_values"])
    print("overall delta", checks["overall_delta_distribution"])
    print("badge rows", checks["badge_rows"], "tiers", checks["badge_tier_distribution"], "tier mismatches", checks["badge_tier_mismatches"], "total mismatches", checks["badge_total_mismatches"])
    print("hotzone pages", checks["hotzone_pages"], "by type", checks["hotzone_pages_by_type"], "status totals", checks["hotzone_status_totals"])
    print("team rosters", checks["team_roster_rows"], "unique players", checks["team_rosters_unique_players"], "missing pages", checks["team_rosters_missing_player_pages"])
    for slot, v in checks["team_roster_vs_player_page"].items():
        print(f" cross {slot}: match={v['match']} mismatch={v['mismatch']}", ("sample=" + json.dumps(v["mismatch_sample"][:2], ensure_ascii=False)) if v["mismatch"] else "")
    if "sqlite" in report:
        print("sqlite:", {k: v for k, v in report["sqlite"].items() if not k.startswith("sample")})
        print("sqlite top10 current:", report["sqlite"]["sample_top10"])
    if errors:
        print("ERRORS:", len(errors))
        for e in errors[:20]:
            print("  ", e["check"], e["msg"], str(e.get("sample"))[:300])
    if warnings:
        print("WARNINGS:", len(warnings))
        for w in warnings[:25]:
            print("  ", w["check"], w["msg"], str(w.get("sample"))[:240])


if __name__ == "__main__":
    main()
