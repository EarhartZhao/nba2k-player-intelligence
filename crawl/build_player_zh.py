#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build data/player_names_zh.json: Chinese display names for every unique athlete in the dataset.

Priority: curated studio names (PLAYER_ALIASES first formal name) -> public Hupu NBA-Watch names_zh -> NBA-Watch seed name_cn -> machine transliteration via Google Translate endpoint (cached to the output file).
"""
import json, re, sys, time, unicodedata
from pathlib import Path
import requests
from web_i18n import PLAYER_ALIASES

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "player_names_zh.json"
HUPU = ROOT / "raw" / "reference" / "hupu_names_zh.json"
SEED = Path("/tmp/players_seed.json")

def norm(s: str) -> str:
    s = s.replace("’", "'").replace("‘", "'").replace("–", "-").replace("—", "-")
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower().replace(".", "").replace("'", "")
    s = re.sub(r"\b(jr|sr|ii|iii|iv)\b", " ", s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()

# Manually preferred mainland-style names for the current players not covered by public dictionaries.
MANUAL = {
    "World B. Free": "沃尔德·B·弗里",
    "Fat Lever": "法特·利弗",
    "Sleepy Floyd": "斯利皮·弗洛伊德",
    "Hot Rod Williams": "热棒·威廉姆斯",
    "Popeye Jones": "波派·琼斯",
    "Yuki Kawamura": "河村勇辉",
    "Yuta Tabuse": "田卧勇太",
    "Alexandre Sarr": "亚历山大·萨尔",
    "Carlton Carrington": "卡尔顿·卡林顿",
    "Mohamed Bamba": "穆罕默德·班巴",
    "Nicolas Claxton": "尼古拉斯·克拉克斯顿",
    "Ron Holland": "罗恩·霍兰德",
    "Sviatoslav Mykhailiuk": "斯维亚托斯拉夫·米哈伊柳克",
    "Tyreke Key": "泰瑞克·基",
    # Sr/Jr/II/III pairs: keep father and son names distinct.
    "Gary Payton II": "加里·佩顿二世",
    "Gary Trent": "加里·特伦特",
    "Jabari Smith": "贾巴里·史密斯",
    "Jaren Jackson": "贾伦·杰克逊",
    "Larry Nance": "拉里·南斯",
    "Ron Harper Jr.": "小罗恩·哈珀",
    "Tim Hardaway Jr.": "小蒂姆·哈达威",
    "Marvin Bagley III": "马文·巴格利三世",
    "Robert Williams III": "罗伯特·威廉姆斯三世",
    "Trey Murphy III": "特雷·墨菲三世",
    "Kelly Oubre Jr.": "小凯利·乌布雷",
    "Wendell Carter Jr.": "小温德尔·卡特",
}

def translate_batch(names):
    # Add basketball context so nickname-like first names are transliterated as people,
    # not semantically translated ("Spud Webb" -> 斯普德·韦伯 rather than 马铃薯韦伯).
    q = "\n".join(f"{n} (NBA basketball player)" for n in names)
    r = requests.get(
        "https://translate.googleapis.com/translate_a/single",
        params={"client": "gtx", "sl": "en", "tl": "zh-CN", "dt": "t", "q": q},
        headers={"User-Agent": "Mozilla/5.0 (Scout27 local name localization)"},
        timeout=40,
    )
    r.raise_for_status()
    data = r.json()
    text = "".join(seg[0] for seg in data[0])
    out = []
    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue
        line = re.sub(r"\s*[（(]\s*NBA[^）)]*[)）]\s*$", "", line).strip()
        # Some entries come back as "中文名（English Name）": drop the duplicated Latin-script original.
        line = re.sub(r"\s*[（(][^（）()]*[A-Za-z][^（）()]*[)）]\s*$", "", line).strip()
        out.append(line)
    return out

def main():
    data = json.loads((ROOT / "web" / "public" / "data" / "nba2k27.json").read_text(encoding="utf-8"))
    athletes = sorted({p["name"] for p in data["players"]})
    hupu = json.loads(HUPU.read_text(encoding="utf-8"))["names"]
    hupu_n = {norm(k): v for k, v in hupu.items()}
    seed_n = {}
    if SEED.exists():
        for p in json.loads(SEED.read_text(encoding="utf-8")).get("players", []):
            if p.get("name_cn"):
                seed_n.setdefault(norm(p["name_en"]), p["name_cn"])
    studio_n = {norm(k): v[0] for k, v in PLAYER_ALIASES.items()}
    out = {}
    missing = []
    for name in athletes:
        k = norm(name)
        if name in MANUAL:
            out[name] = {"zh": MANUAL[name], "source": "manual"}
        elif k in studio_n:
            out[name] = {"zh": studio_n[k], "source": "studio"}
        elif k in hupu_n:
            out[name] = {"zh": hupu_n[k], "source": "hupu"}
        elif k in seed_n:
            out[name] = {"zh": seed_n[k], "source": "nbawatch_seed"}
        else:
            missing.append(name)
    print("base coverage", len(out), "/", len(athletes), "to machine-transliterate", len(missing))
    # Machine transliteration for the rest (batched; verify line count, fallback per-name).
    if missing:
        B = 32
        for i in range(0, len(missing), B):
            batch = missing[i:i+B]
            try:
                trans = translate_batch(batch)
            except Exception as e:
                print("batch error", i, e)
                trans = []
            if len(trans) != len(batch):
                print("line mismatch at", i, len(trans), "vs", len(batch), "-> per-name fallback")
                trans = []
                for name in batch:
                    ok = False
                    for attempt in range(3):
                        try:
                            res = translate_batch([name])
                            if res:
                                trans.append(res[0]); ok = True; break
                        except Exception as e:
                            time.sleep(1.0 + attempt)
                    if not ok:
                        trans.append(name)
                    time.sleep(0.08)
            for name, zh in zip(batch, trans):
                if not re.search(r"[\u4e00-\u9fff]", zh):
                    # Some stage names are not recognized with context; retry plain or keep a manual override.
                    try:
                        plain = translate_batch([name])
                        zh = plain[0] if plain else zh
                    except Exception:
                        pass
                out[name] = {"zh": zh, "source": "machine_transliteration"}
            print(f"  translated {min(i+B,len(missing))}/{len(missing)}")
            time.sleep(0.12)
    # Validate: every player has a non-empty Chinese name containing CJK.
    bad = []
    for name in athletes:
        zh = out.get(name, {}).get("zh", "")
        if not zh or not re.search(r"[\u4e00-\u9fff]", zh):
            bad.append((name, zh))
    print("total:", len(out), "bad/non-CJK:", bad[:20], "count", len(bad))
    from collections import Counter
    print("sources:", dict(Counter(v["source"] for v in out.values())))
    if bad:
        raise SystemExit("Some names lack Chinese: " + repr(bad[:20]))
    OUT.write_text(json.dumps({"updated": "2026-12-24", "count": len(out), "names": out}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("written", OUT, OUT.stat().st_size)

if __name__ == "__main__":
    main()
