#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Compile data/players.jsonl + data/teams.jsonl into the compact frontend dataset web/public/data/nba2k27.json."""
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from web_i18n import (
    ATTR_ZH, ATTR_GROUP_ZH, ATTR_GROUP_KEYS, CATEGORY_ZH, POSITION_ZH, PAGE_TYPE_META, TIERS, TIER_RANK,
    BADGE_CATEGORY_ZH, BADGE_ZH, TEAM_ZH, COUNTRY_ZH, PLAYER_ALIASES,
)

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "web" / "public" / "data" / "nba2k27.json"

CATEGORY_ORDER = ["outside_scoring", "athleticism", "inside_scoring", "playmaking", "defense", "rebounding", "intangibles", "potential", "total_attributes"]
ATTR_ORDER = [
    "three_point_shot", "mid_range_shot", "close_shot", "free_throw", "offensive_consistency", "shot_iq",
    "speed", "strength", "agility", "vertical", "hustle", "stamina", "overall_durability",
    "layup", "driving_dunk", "standing_dunk", "post_hook", "post_fade", "post_control", "draw_foul", "hands",
    "ball_handle", "speed_with_ball", "pass_accuracy", "pass_vision", "pass_iq",
    "block", "steal", "pass_perception", "interior_defense", "perimeter_defense", "defensive_consistency", "help_defense_iq",
    "defensive_rebound", "offensive_rebound",
]
HOTZONE_ORDER = [
    ("under_the_basket", "篮下"), ("close_left", "左侧近距离"), ("close_middle", "中路近距离"), ("close_right", "右侧近距离"),
    ("mid_left", "左侧中距离"), ("mid_elbow_left", "左肘区中距离"), ("mid_middle", "弧顶中距离"), ("mid_elbow_right", "右肘区中距离"), ("mid_right", "右侧中距离"),
    ("three_left", "左侧底角三分"), ("three_elbow_left", "左翼三分"), ("three_middle", "弧顶三分"), ("three_elbow_right", "右翼三分"), ("three_right", "右侧底角三分"),
]
BADGE_CATEGORY_ORDER = ["Finishing", "Shooting", "Playmaking", "Defense", "Rebounding", "Physical"]
PAGE_TYPES = {m["key"] for m in PAGE_TYPE_META}


def zh_team(name):
    if not name:
        return ""
    if name.endswith(" (Two-Way Contract)"):
        base = name[: -len(" (Two-Way Contract)")]
        return zh_team(base) + "（双向合同）"
    if name in TEAM_ZH:
        return TEAM_ZH[name]
    if name.startswith("All-Time "):
        rest = name[len("All-Time "):]
        return "队史最佳 · " + TEAM_ZH.get(rest, rest)
    m = re.match(r"^(\d{4}-\d{2}) (.+)$", name)
    if m:
        return m.group(1) + " · " + TEAM_ZH.get(m.group(2), m.group(2))
    m = re.match(r"^All-Decade (\d{4})s All-Stars$", name)
    if m:
        return f"{m.group(1)}年代全明星"
    return name


def zh_country(raw):
    if not raw:
        return None
    parts = [p.strip() for p in raw.split("/") if p.strip()]
    return " / ".join(COUNTRY_ZH.get(p, p) for p in parts)


def rng(values, default=(0, 99)):
    vals = [v for v in values if v is not None]
    return [min(vals), max(vals)] if vals else list(default)


def main():
    players = [json.loads(l) for l in open(DATA / "players.jsonl", encoding="utf-8")]
    teams = [json.loads(l) for l in open(DATA / "teams.jsonl", encoding="utf-8")]
    name_zh_doc = json.loads((DATA / "player_names_zh.json").read_text(encoding="utf-8"))
    NAME_ZH = {k: v["zh"] for k, v in name_zh_doc["names"].items()}
    missing_name_zh = sorted({p["name"] for p in players} - set(NAME_ZH))
    assert not missing_name_zh, f"missing Chinese player names: {missing_name_zh[:20]}"

    # ---- metadata: attributes ----
    attr_defs = {}
    groups = []
    for gkey in ["outside_scoring", "athleticism", "inside_scoring", "playmaking", "defense", "rebounding"]:
        gen = next(k for k, v in ATTR_GROUP_KEYS.items() if v == gkey)
        zh_group = ATTR_GROUP_ZH[gen]
        attr_keys = [k for k in ATTR_ORDER if next(kk for kk, vv in ATTR_GROUP_KEYS.items() if vv == gkey) == gen]
        # safer explicit mapping from each attr's category, filled after all players parsed below
        groups.append({"key": gkey, "zh": zh_group, "en": gen, "attrs": []})
    group_by_key = {g["key"]: g for g in groups}
    # category of each attr from the source records (all consistent)
    attr_cat = {}
    for p in players:
        for ak, a in p["attributes"].items():
            attr_cat.setdefault(ak, a["category"])
    for ak in ATTR_ORDER:
        zh, abbr = ATTR_ZH[ak]
        gen = attr_cat[ak]
        gkey = ATTR_GROUP_KEYS[gen]
        attr_defs[ak] = {"key": ak, "zh": zh, "abbr": abbr, "en": ak.replace("_", " ").title(), "group": gkey}
        group_by_key[gkey]["attrs"].append(ak)
    # use source label for exact English attribute name
    for p in players[:1]:
        pass
    label_map = {}
    for p in players:
        for ak, a in p["attributes"].items():
            label_map.setdefault(ak, a["label"])
    for ak, d in attr_defs.items():
        d["en"] = label_map.get(ak, d["en"])
        d["groupZh"] = group_by_key[d["group"]]["zh"]

    # ---- metadata: badge dictionary ----
    badge_names = {}
    for p in players:
        for b in p["badges"]:
            n = b["name"]
            if n not in badge_names:
                badge_names[n] = b
    badge_dict = {}
    missing_badge_zh = []
    for n, b in badge_names.items():
        if n not in BADGE_ZH:
            missing_badge_zh.append(n)
            zh, desc_zh = n, ""
        else:
            zh, desc_zh = BADGE_ZH[n]
        badge_dict[n] = {
            "zh": zh, "en": n, "category": b["category"], "categoryZh": BADGE_CATEGORY_ZH.get(b["category"], b["category"]),
            "descEn": b["description"] or "", "descZh": desc_zh,
        }

    # ---- aliases that actually match an athlete name (normalize curly apostrophes) ----
    names = {p["name"] for p in players}
    def norm_apos(x):
        return x.replace("\u2019", "'").replace("\u2018", "'")
    actual_by_norm = {norm_apos(n): n for n in names}
    alias_out = {}
    missing_alias_keys = []
    for k, v in PLAYER_ALIASES.items():
        actual = actual_by_norm.get(norm_apos(k))
        if actual:
            alias_out[actual] = v
        else:
            missing_alias_keys.append(k)

    # ---- teams for filter options ----
    team_list = []
    for t in sorted(teams, key=lambda x: (x["team_type"], x["name"])):
        team_list.append({"slug": t["slug"], "key": t["key"], "en": t["name"], "zh": zh_team(t["name"]), "type": t["team_type"]})

    # ---- players compact ----
    out_players = []
    unresolved_teams = set()
    for p in players:
        team_en = p.get("team_name") or ""
        if p["page_type"] == "free_agent":
            team_en_idx, team_zh, team_slug = "Free Agency", "自由球员", "free-agency"
        else:
            team_en_idx = team_en
            team_zh = zh_team(team_en)
            team_slug = p.get("team_slug") or ""
            if team_en and team_zh == team_en and not re.search(r"[\u4e00-\u9fff]", team_zh):
                unresolved_teams.add(team_en)
        cats = []
        for ck in CATEGORY_ORDER:
            c = (p.get("categories") or {}).get(ck)
            if c is None:
                cats.append([None, None, None])
            else:
                cats.append([c.get("grade"), c.get("grade_numeric"), c.get("delta")])
        attrs = []
        for ak in ATTR_ORDER:
            a = (p.get("attributes") or {}).get(ak)
            attrs.append([None, None] if a is None else [a.get("value"), a.get("delta")])
        bc = p.get("badge_counts") or {}
        bc_arr = [bc.get(k) for k in ("legendary", "hall_of_fame", "gold", "silver", "bronze", "total")]
        badges = []
        for b in p.get("badges") or []:
            rank = TIER_RANK.get(b.get("tier"))
            if rank is None:
                continue
            badges.append([b["name"], rank])
        hz = None
        if p.get("hot_zones") is not None:
            hmap = {"hot": "H", "neutral": "N", "cold": "C"}
            hz = "".join(hmap.get((p["hot_zones"] or {}).get(z), "N") for z, _ in HOTZONE_ORDER)
        # Fixed, URL-derived public player id used by favorites / lineup import-export strings.
        pid = p["key"]
        assert re.match(r"^[a-z0-9-]+$", pid), f"unsafe player id: {pid}"
        out_players.append({
            "id": pid, "key": pid, "url": p["url"], "name": p["name"], "nameZh": NAME_ZH[p["name"]], "pt": p["page_type"],
            "teamSlug": team_slug, "teamEn": team_en_idx, "teamZh": team_zh,
            "pos": p.get("positions") or [], "jersey": p.get("jersey"), "archetype": p.get("archetype"),
            "htCm": p.get("height_cm"), "htDisp": p.get("height_display"),
            "wtKg": p.get("weight_kg"), "wtLbs": p.get("weight_lbs"), "wtDisp": p.get("weight_display"),
            "wsCm": p.get("wingspan_cm"), "wsDisp": p.get("wingspan_display"),
            "yrs": p.get("years_in_league"), "birth": p.get("birthdate"), "birthIso": p.get("birthdate_iso"),
            "hometown": p.get("hometown"), "prior": p.get("prior_to"),
            "nat": p.get("nationality"), "natZh": zh_country(p.get("nationality")),
            "ovr": p.get("overall"), "avail": bool(p.get("rating_available")), "delta": p.get("overall_delta"),
            "cats": cats, "attrs": attrs, "bc": bc_arr, "badges": badges, "hz": hz,
        })
    out_players.sort(key=lambda x: x["key"])

    # ---- bounds ----
    bounds = {
        "overall": rng([p["ovr"] for p in out_players], (25, 99)),
        "attrs": {ak: rng([(p["attrs"][i][0]) for p in out_players], (25, 99)) for i, ak in enumerate(ATTR_ORDER)},
        "heightCm": rng([p["htCm"] for p in out_players], (160, 230)),
        "weightKg": rng([p["wtKg"] for p in out_players], (60, 150)),
        "wingspanCm": rng([p["wsCm"] for p in out_players], (160, 250)),
        "yearsInLeague": rng([p["yrs"] for p in out_players], (0, 25)),
    }

    meta = {
        "game": "NBA 2K27",
        "source": "https://www.2kratings.com/",
        "snapshot": "2026-12-24",
        "scope": "NBA 2K27 · 不含 WNBA",
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "counts": {"players": len(out_players), "uniqueNames": len(names)},
        "attrOrder": ATTR_ORDER,
        "attrDefs": attr_defs,
        "attrGroups": groups,
        "categoryOrder": CATEGORY_ORDER,
        "categories": {k: {"zh": v[0], "en": v[1]} for k, v in CATEGORY_ZH.items()},
        "tiers": TIERS,
        "badgeCountOrder": ["legendary", "hall_of_fame", "gold", "silver", "bronze", "total"],
        "badgeCategoryOrder": BADGE_CATEGORY_ORDER,
        "badgeCategories": BADGE_CATEGORY_ZH,
        "badges": badge_dict,
        "positions": {k: {"zh": v[0], "short": v[1], "en": v[2]} for k, v in POSITION_ZH.items()},
        "positionOrder": ["PG", "SG", "SF", "PF", "C"],
        "pageTypes": PAGE_TYPE_META,
        "hotZoneOrder": [{"key": k, "zh": zh} for k, zh in HOTZONE_ORDER],
        "teams": team_list,
        "aliases": alias_out,
        "bounds": bounds,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"meta": meta, "players": out_players}, f, ensure_ascii=False, separators=(",", ":"))

    print("web data written:", OUT, f"{OUT.stat().st_size / 1024:.0f} KB")
    print("players:", len(out_players), "badges:", len(badge_dict), "teams:", len(team_list), "aliases matched:", len(alias_out), "zh names:", len(NAME_ZH))
    print("missing badge zh:", missing_badge_zh)
    print("unresolved team zh:", sorted(unresolved_teams))
    print("alias keys not in players:", missing_alias_keys[:20], "count", len(missing_alias_keys))
    print("bounds overall", bounds["overall"], "height", bounds["heightCm"], "weight", bounds["weightKg"], "wingspan", bounds["wingspanCm"], "years", bounds["yearsInLeague"])
    print("page types:", dict(Counter(p["pt"] for p in out_players)), "hotzones:", sum(1 for p in out_players if p["hz"] is not None))
    # sanity: all attributes zh + en present
    assert all(d["zh"] and d["en"] for d in attr_defs.values())
    assert not missing_badge_zh, missing_badge_zh


if __name__ == "__main__":
    main()
