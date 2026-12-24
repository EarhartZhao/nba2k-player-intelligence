#!/usr/bin/env python3
"""Parse every crawled player page into data/players.jsonl.

Scope note (per user): rating-history (`#nav-years`) and other-version relations
are intentionally NOT extracted. Teammates list is not extracted either.
Everything else the player page exposes is captured here, with nulls where a version
simply does not publish a field (e.g. classic cards have no hot zones).

Can be re-run at any time; it reads raw/html/*.html.gz and the queue, and is idempotent.
"""
import gzip
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw" / "html"
DATA = ROOT / "data"
STATE = ROOT / ".state"
DATA.mkdir(exist_ok=True)
BASE = "https://www.2kratings.com"

ATTR_ORDER = [
    "three_point_shot", "mid_range_shot", "close_shot", "free_throw", "offensive_consistency", "shot_iq",
    "speed", "strength", "agility", "vertical", "hustle", "stamina", "overall_durability",
    "layup", "driving_dunk", "standing_dunk", "post_hook", "post_fade", "post_control", "draw_foul", "hands",
    "ball_handle", "speed_with_ball", "pass_accuracy", "pass_vision", "pass_iq",
    "block", "steal", "pass_perception", "interior_defense", "perimeter_defense", "defensive_consistency", "help_defense_iq",
    "defensive_rebound", "offensive_rebound",
]
CATEGORY_ORDER = ["Outside Scoring", "Athleticism", "Inside Scoring", "Playmaking", "Defense", "Rebounding", "Intangibles", "Potential", "Total Attributes"]
CATEGORY_KEYS = {
    "Outside Scoring": "outside_scoring", "Athleticism": "athleticism", "Inside Scoring": "inside_scoring",
    "Playmaking": "playmaking", "Defense": "defense", "Rebounding": "rebounding", "Intangibles": "intangibles",
    "Potential": "potential", "Total Attributes": "total_attributes",
}
HOTZONE_ORDER = [
    "under_the_basket", "close_left", "close_middle", "close_right",
    "mid_left", "mid_elbow_left", "mid_middle", "mid_elbow_right", "mid_right",
    "three_left", "three_elbow_left", "three_middle", "three_elbow_right", "three_right",
]
HOTZONE_COLORS = {"#e53935": "hot", "#999999": "neutral", "#2097f3": "cold"}
BADGE_TIER = {"legendary": "legendary", "legend": "legendary", "hof": "hall_of_fame", "hall_of_fame": "hall_of_fame", "gold": "gold", "silver": "silver", "bronze": "bronze"}
BADGE_COUNT_KEYS = {
    "Legendary Badges": "legendary", "Hall of Fame Badges": "hall_of_fame", "Gold Badges": "gold",
    "Silver Badges": "silver", "Bronze Badges": "bronze", "Total Badges": "total",
}


def norm(s):
    if s is None:
        return None
    return re.sub(r"\s+", " ", s.replace("\xa0", " ")).strip()


def slugify(s):
    s = norm(s).lower().replace("3pt", "3pt")
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")


def parse_int(s):
    if s is None:
        return None
    s = norm(str(s)).replace(",", "")
    m = re.match(r"^[+-]?\d+", s)
    return int(m.group(0)) if m else None


def parse_delta(el):
    if el is None:
        return None
    t = norm(el.get_text(" ", strip=True)).replace("−", "-").replace("–", "-")
    if not t:
        return None
    m = re.search(r"([+-])\s*(\d+)", t)
    if m:
        v = int(m.group(2))
        return -v if m.group(1) == "-" else v
    try:
        return int(t)
    except ValueError:
        return None


def parse_cm(s):
    if not s:
        return None
    m = re.search(r"\((\d+)\s*cm\)", s)
    return int(m.group(1)) if m else None


def parse_measure(s):
    """'6\'8\" (203cm)' -> (display, cm)."""
    if not s:
        return None, None
    s = norm(s)
    cm = parse_cm(s)
    display = norm(re.sub(r"\s*\(\d+\s*cm\)\s*$", "", s))
    return display, cm


def parse_birthdate(s):
    if not s:
        return None
    s = norm(s)
    for fmt in ("%B %d, %Y", "%b %d, %Y", "%B %d %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


def classify_page(league, version_label, team_label):
    if league == "WNBA":
        return "wnba"
    lab = version_label or team_label or ""
    if lab.startswith("Current "):
        return "current"
    if lab.startswith("All-Time "):
        return "all_time"
    if lab.startswith("All-Decade "):
        return "all_decade"
    if re.match(r"^\d{4}-\d{2}\s", lab):
        return "classic"
    if lab in ("Free Agent", "Free Agents") or team_label in ("Free Agent",):
        return "free_agent"
    return "other"


def parse_player(path, url, diagnostics):
    key = path.name.replace(".html.gz", "")
    raw = gzip.open(path, "rt", encoding="utf-8").read()
    soup = BeautifulSoup(raw, "lxml")
    title = norm(soup.title.get_text()) if soup.title else None
    if not title or "2K27" not in title:
        diagnostics["title_not_2k27"].append({"key": key, "title": title})

    pi = soup.select_one(".player-info")
    if pi is None:
        raise ValueError("no .player-info block")
    name = norm(pi.select_one("h1").get_text(" ", strip=True))

    # ---- title / version label ----
    m = re.search(r"\(([^()]*)\)\s*$", title or "")
    version_label = m.group(1) if m else None

    # ---- bio block ----
    bio = {}
    for p in pi.select(".header-subtitle p"):
        txt = norm(p.get_text(" ", strip=True))
        if not txt or ":" not in txt:
            continue
        k, v = txt.split(":", 1)
        k = norm(k)
        v = norm(v)
        bio[k] = v
        link = p.find("a", href=True)
        if k == "Team" and link:
            bio["__team_href"] = link["href"]

    cmp_btn = soup.select_one(".cmp-btn-set")
    cmp_team = norm(cmp_btn.get("data-team")) if cmp_btn and cmp_btn.get("data-team") else None
    if version_label is None:
        version_label = cmp_team
    site_player_id = None
    if cmp_btn and cmp_btn.get("data-id"):
        try:
            site_player_id = int(cmp_btn.get("data-id"))
        except ValueError:
            pass

    team_name = bio.get("Team")
    team_href = bio.get("__team_href")
    if not team_name and cmp_btn:
        team_name = cmp_team
    team_slug = None
    if team_href:
        team_slug = team_href.rstrip("/").split("/")[-1]
    elif team_name:
        team_slug = slugify(team_name)

    is_wnba = url.startswith(BASE + "/wnba/")
    league = "WNBA" if is_wnba else "NBA"
    page_type = classify_page(league, version_label, cmp_team)

    # ---- simple bio fields ----
    nationality = bio.get("Nationality")
    jersey = bio.get("Jersey")
    if jersey:
        jersey = jersey.lstrip("#")
    positions = [x.strip() for x in bio.get("Position", "").split("/") if x.strip()] if bio.get("Position") else []
    archetype = bio.get("Archetype")
    height_display, height_cm = parse_measure(bio.get("Height"))
    wingspan_display, wingspan_cm = parse_measure(bio.get("Wingspan"))
    weight_raw = bio.get("Weight")
    weight_lbs = weight_kg = weight_display = None
    if weight_raw:
        mw = re.search(r"(\d+)\s*lbs?\s*\((\d+)\s*kg\)", weight_raw)
        if mw:
            weight_lbs, weight_kg = int(mw.group(1)), int(mw.group(2))
            weight_display = weight_raw.split("(")[0].strip()
        else:
            weight_display = weight_raw
    playing_years = None
    league_word = None
    for k, v in bio.items():
        if k.startswith("Year(s) in the"):
            mm = re.match(r"Year\(s\) in the\s+(.+)$", k)
            league_word = mm.group(1) if mm else None
            playing_years = parse_int(v)
    birthdate = bio.get("Birthdate")
    birthdate_iso = parse_birthdate(birthdate)
    hometown = bio.get("Hometown")
    prior_to = None
    prior_key = None
    for k, v in bio.items():
        if k.startswith("Prior to"):
            prior_to = v
            prior_key = k
    known_keys = {"Nationality", "Team", "Jersey", "Position", "Archetype", "Height", "Weight", "Wingspan", "Birthdate", "Hometown", "__team_href"}
    extra_bio = {k: v for k, v in bio.items() if k not in known_keys and not k.startswith("Year(s) in the") and not k.startswith("Prior to")}
    if extra_bio:
        diagnostics["unknown_bio_keys"].append({"key": key, "extra": extra_bio})
    for label in ("Nationality", "Team", "Jersey", "Position", "Height", "Weight", "Wingspan"):
        if label not in bio:
            diagnostics["missing_bio_fields"][label].append(key)

    # ---- overall ----
    ovr_el = soup.select_one(".attribute-box-player")
    overall = parse_int(ovr_el.get_text(strip=True)) if ovr_el else None
    if overall is None:
        diagnostics["missing_overall"].append(key)

    caption_el = soup.select_one("figcaption")
    overall_delta = None
    trend_text = None
    if caption_el:
        trend_text = norm(caption_el.get_text(" ", strip=True))
        mi = re.search(r"increased by (\d+)", trend_text)
        md = re.search(r"decreased by (\d+)", trend_text)
        if mi:
            overall_delta = int(mi.group(1))
        elif md:
            overall_delta = -int(md.group(1))
        elif re.search(r"not changed|unchanged|no change", trend_text):
            overall_delta = 0
        elif re.search(r"Rating is \d+\s*$", trend_text):
            # free-agent / cards without a movement tracker: no delta is published
            overall_delta = None
        else:
            diagnostics["unmatched_trend_caption"].append({"key": key, "text": trend_text})

    # ---- attributes ----
    pane = soup.find(id="nav-attributes")
    attributes = {}
    categories = {}
    if pane is None:
        diagnostics["missing_sections"]["nav-attributes"].append(key)
    else:
        for card in pane.select(".card"):
            h4 = card.select_one(".card-header h4")
            if not h4:
                continue
            cat = norm(h4.get_text(" ", strip=True))
            header = card.select_one(".card-header")
            grade_el = header.select_one(".attribute-box") if header else None
            grade_text = norm(grade_el.get_text(strip=True)) if grade_el else None
            cat_delta = parse_delta(header.select_one(".exponent")) if header else None
            ck = CATEGORY_KEYS.get(cat, slugify(cat))
            grade_numeric = parse_int(grade_text) if grade_text and re.match(r"^[0-9,]+$", grade_text) else None
            categories[ck] = {"category": cat, "grade": grade_text, "grade_numeric": grade_numeric, "delta": cat_delta}
            for li in card.select("li"):
                span = li.find("span")
                if not span:
                    continue
                label = norm(span.get_text(" ", strip=True))
                if not label:
                    continue
                box = li.select_one(".attribute-box")
                value = parse_int(box.get_text(strip=True)) if box else None
                delta = parse_delta(li.select_one(".exponent"))
                ak = slugify(label)
                if ak in attributes:
                    diagnostics["duplicate_attributes"].append({"key": key, "attr": ak})
                attributes[ak] = {"label": label, "value": value, "delta": delta, "category": cat}
        # order attributes canonically
        ordered = {}
        for ak in ATTR_ORDER:
            if ak in attributes:
                ordered[ak] = attributes.pop(ak)
        # keep any unexpected extras after canonical ones
        ordered.update(attributes)
        attributes = ordered
        missing_attrs = [ak for ak in ATTR_ORDER if ak not in attributes]
        if missing_attrs:
            diagnostics["missing_attrs"].append({"key": key, "missing": missing_attrs})
        if len(attributes) != len(ATTR_ORDER):
            diagnostics["attr_count_anomaly"].append({"key": key, "count": len(attributes)})
        missing_cats = [c for c in CATEGORY_ORDER if CATEGORY_KEYS[c] not in categories]
        if missing_cats:
            diagnostics["missing_categories"].append({"key": key, "missing": missing_cats})

    # ---- badges ----
    badges = []
    badge_counts = None
    bc = soup.select_one(".badges-container")
    if bc:
        badge_counts = {}
        for sp in bc.select(".badge-count"):
            # Bootstrap tooltips sometimes move `title` into `data-original-title`;
            # the img alt text is the final fallback.
            t = norm(sp.get("title") or sp.get("data-original-title") or "")
            if not t:
                img_alt = sp.parent.find("img") if sp.parent else None
                if img_alt and img_alt.get("alt"):
                    t = norm(img_alt.get("alt"))
            k = BADGE_COUNT_KEYS.get(t)
            if k is None:
                diagnostics["unknown_badge_count_titles"].append({"key": key, "title": t})
                k = slugify(t)
            badge_counts[k] = parse_int(sp.get_text(strip=True))
        for k in ("legendary", "hall_of_fame", "gold", "silver", "bronze", "total"):
            badge_counts.setdefault(k, None)
    all_pane = soup.find(id="pills-all")
    if all_pane is not None:
        seen_badges = set()
        for card in all_pane.select(".badge-card"):
            h4 = card.select_one("h4")
            if not h4:
                continue
            bname = norm(h4.get_text(" ", strip=True))
            pill = card.select_one(".badge-pill")
            bcat = norm(pill.get_text(" ", strip=True)) if pill else None
            desc = card.select_one(".badge-description")
            bdesc = norm(desc.get_text(" ", strip=True)) if desc else None
            img = card.find("img")
            src = ""
            if img:
                src = img.get("data-src") or img.get("src") or ""
            tier = None
            mt = re.search(r"-([A-Za-z0-9_]+)\.(?:png|jpe?g|webp|svg)(?:\?.*)?$", src, re.I)
            if mt:
                suffix = mt.group(1).lower()
                tier = BADGE_TIER.get(suffix)
                if tier is None:
                    # Icon files without a tier suffix (e.g. 50-unpluckable.png) are the
                    # site's Legendary tier. Verified on all 67 affected pages: the count
                    # of such cards equals the summary's "Legendary Badges" total.
                    tier = "legendary"
                    diagnostics["legendary_badges_without_tier_suffix"].append({"key": key, "suffix": suffix, "badge": bname, "src": src[:160]})
            else:
                diagnostics["badge_without_tier"].append({"key": key, "badge": bname, "src": src[:160]})
            # The site sometimes lists the same badge at two tiers (e.g. gold + bronze)
            # for older classic cards. Keep every published entry so counts match the summary.
            if bname in seen_badges:
                diagnostics["duplicate_badges"].append({"key": key, "badge": bname, "tier": tier})
            seen_badges.add(bname)
            badges.append({"name": bname, "category": bcat, "tier": tier, "description": bdesc})
    elif bc:
        diagnostics["badges_container_without_all_pane"].append(key)
    if badge_counts is None and badges:
        diagnostics["badges_without_summary"].append(key)
    if badge_counts is not None:
        counted = sum(badge_counts.get(k) or 0 for k in ("legendary", "hall_of_fame", "gold", "silver", "bronze"))
        tot = badge_counts.get("total")
        if tot is not None and len(badges) != tot:
            diagnostics["badge_total_mismatch"].append({"key": key, "list": len(badges), "summary_total": tot})
        if tot is not None and counted != tot:
            diagnostics["badge_sum_mismatch"].append({"key": key, "counted": counted, "summary_total": tot})
        by_tier = Counter(b["tier"] for b in badges)
        for tk in ("legendary", "hall_of_fame", "gold", "silver", "bronze"):
            if badge_counts.get(tk) is not None and by_tier.get(tk, 0) != badge_counts[tk]:
                diagnostics["badge_tier_mismatch"].append({"key": key, "tier": tk, "list": by_tier.get(tk, 0), "summary": badge_counts[tk]})

    # ---- hot zones ----
    hot_zones = None
    hz = soup.find(id="nav-hotzones")
    if hz is not None:
        style_el = hz.find("style")
        style_text = style_el.get_text() if style_el else ""
        fills = re.findall(r"/\*\s*([A-Za-z0-9_]+)\s*\*/\s*\.[^{]+\{\s*fill\s*:\s*([^;}\s]+)", style_text)
        zones = {}
        for zname, color in fills:
            zk = zname.lower()
            if zk in ("floor", "ring"):
                continue
            status = HOTZONE_COLORS.get(color.lower())
            if status is None:
                diagnostics["unknown_hotzone_colors"].append({"key": key, "zone": zname, "color": color})
            zones[zk] = status
        if len(zones) != 14:
            diagnostics["hotzone_count_anomaly"].append({"key": key, "zones": len(zones)})
        missing_zones = [z for z in HOTZONE_ORDER if z not in zones]
        if missing_zones:
            diagnostics["missing_hotzones"].append({"key": key, "missing": missing_zones})
        ordered_zones = {z: zones.get(z) for z in HOTZONE_ORDER if z in zones}
        ordered_zones.update({z: s for z, s in zones.items() if z not in ordered_zones})
        hot_zones = ordered_zones
    else:
        diagnostics["no_hotzones_by_type"][page_type] += 1

    if bc is None:
        diagnostics["no_badge_container_by_type"][page_type] += 1

    # Assemble canonical record (no rating history, no version relations, no teammates).
    rec = {
        "key": key,
        "url": url,
        "site_player_id": site_player_id,
        "name": name,
        "title": title,
        "league": league,
        "page_type": page_type,
        "version_label": version_label,
        "team_name": team_name,
        "team_slug": team_slug,
        "nationality": nationality,
        "jersey": jersey,
        "positions": positions,
        "archetype": archetype,
        "height_display": height_display,
        "height_cm": height_cm,
        "weight_display": weight_display,
        "weight_lbs": weight_lbs,
        "weight_kg": weight_kg,
        "wingspan_display": wingspan_display,
        "wingspan_cm": wingspan_cm,
        "years_in_league": playing_years,
        "years_in_league_label": league_word,
        "birthdate": birthdate,
        "birthdate_iso": birthdate_iso,
        "hometown": hometown,
        "prior_to": prior_to,
        "overall": overall,
        "rating_available": overall is not None,
        "overall_delta": overall_delta,
        "categories": categories,
        "attributes": attributes,
        "badge_counts": badge_counts,
        "badges": badges,
        "hot_zones": hot_zones,
    }
    if extra_bio:
        rec["extra_bio"] = extra_bio
    return rec


def fresh_diagnostics():
    return {
        "title_not_2k27": [], "missing_bio_fields": defaultdict(list), "unknown_bio_keys": [],
        "missing_overall": [], "unmatched_trend_caption": [], "missing_sections": defaultdict(list),
        "duplicate_attributes": [], "missing_attrs": [], "attr_count_anomaly": [], "missing_categories": [],
        "unknown_badge_count_titles": [], "legendary_badges_without_tier_suffix": [], "badge_without_tier": [],
        "duplicate_badges": [], "badges_container_without_all_pane": [], "badges_without_summary": [],
        "badge_total_mismatch": [], "badge_sum_mismatch": [], "badge_tier_mismatch": [],
        "unknown_hotzone_colors": [], "hotzone_count_anomaly": [], "missing_hotzones": [],
        "no_hotzones_by_type": Counter(), "no_badge_container_by_type": Counter(),
        "errors": [],
    }


def plain_diag(d):
    out = {}
    for k, v in d.items():
        if isinstance(v, (Counter, defaultdict)):
            out[k] = dict(v)
        else:
            out[k] = v
    return out


def parse_job(task):
    key, url, path_str = task
    d = fresh_diagnostics()
    try:
        rec = parse_player(Path(path_str), url, d)
        return rec, plain_diag(d), None
    except Exception as e:
        return None, None, f"{key}: {e!r}"[:400]


def merge_diag(master, part):
    for k, v in part.items():
        m = master[k]
        if isinstance(m, Counter):
            m.update(v)
        elif isinstance(m, defaultdict):
            for kk, vv in v.items():
                m[kk].extend(vv)
        elif isinstance(m, list):
            m.extend(v)
        else:
            master[k] = v


def main():
    import argparse
    from concurrent.futures import ProcessPoolExecutor

    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=4)
    args = ap.parse_args()

    queue = {}
    for line in open(STATE / "player_queue.jsonl", encoding="utf-8"):
        r = json.loads(line)
        queue[r["key"]] = r["url"]
    tasks = []
    missing_raw = []
    for key, url in queue.items():
        path = RAW / (key + ".html.gz")
        if not path.exists():
            missing_raw.append(key)
            continue
        tasks.append((key, url, str(path)))

    diagnostics = fresh_diagnostics()
    records = []
    if args.workers <= 1:
        results = (parse_job(t) for t in tasks)
        for rec, part, err in results:
            if rec is not None:
                records.append(rec)
                merge_diag(diagnostics, part)
            else:
                diagnostics["errors"].append({"key": err, "error": err})
    else:
        with ProcessPoolExecutor(max_workers=args.workers) as ex:
            for rec, part, err in ex.map(parse_job, tasks, chunksize=8):
                if rec is not None:
                    records.append(rec)
                    merge_diag(diagnostics, part)
                else:
                    diagnostics["errors"].append({"key": err, "error": err})

    with open(DATA / "players.jsonl", "w", encoding="utf-8") as f:
        for r in records:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    diag = {}
    for k, v in diagnostics.items():
        if isinstance(v, Counter):
            diag[k] = dict(v)
        elif isinstance(v, defaultdict):
            diag[k] = {kk: vv for kk, vv in v.items()}
        elif isinstance(v, list):
            diag[k] = {"count": len(v), "sample": v[:12]}
        else:
            diag[k] = v
    diag["records"] = len(records)
    diag["queue"] = len(queue)
    diag["missing_raw"] = len(missing_raw)
    (STATE / "parse_report.json").write_text(json.dumps(diag, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"parsed {len(records)}/{len(queue)} queue, missing_raw={len(missing_raw)}, errors={len(diagnostics['errors'])}")
    for k in ("title_not_2k27", "missing_overall", "unmatched_trend_caption", "duplicate_attributes", "attr_count_anomaly",
              "badge_total_mismatch", "badge_sum_mismatch", "badge_tier_mismatch",
              "unknown_hotzone_colors", "hotzone_count_anomaly", "missing_hotzones", "errors"):
        v = diagnostics[k]
        if v:
            print(f"  {k}: {len(v)} e.g. {v[:2]}")
    for k in ("missing_attrs", "missing_categories", "missing_sections", "badges_without_summary", "badges_container_without_all_pane"):
        v = diagnostics[k]
        if len(v):
            print(f"  {k}: {len(v)} e.g. {v[:2]}")
    if diagnostics["unknown_bio_keys"]:
        ek = Counter()
        for x in diagnostics["unknown_bio_keys"]:
            for kk in x["extra"]:
                ek[kk] += 1
        print("  unknown bio keys:", dict(ek))
    print("  missing bio fields:", {k: len(v) for k, v in diagnostics["missing_bio_fields"].items() if v})
    print("  no_hotzones_by_type:", dict(diagnostics["no_hotzones_by_type"]))
    print("  no_badge_container_by_type:", dict(diagnostics["no_badge_container_by_type"]))
    types = Counter(r["page_type"] for r in records)
    print("  page_types:", dict(types))


if __name__ == "__main__":
    main()
