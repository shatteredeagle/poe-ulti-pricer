#!/usr/bin/env python3
"""Build prices.json from poe.ninja (PoE1). Usage: fetch-prices.py [league]"""
import json, sys, time, urllib.parse, urllib.request

league = sys.argv[1] if len(sys.argv) > 1 else "Covens"
url = "https://poe.ninja/poe1/api/economy/current/dense/overviews?league=%s&language=en" % urllib.parse.quote(league)
req = urllib.request.Request(url, headers={"User-Agent": "ultimatum-regex/0.1", "Accept": "application/json"})
d = json.load(urllib.request.urlopen(req, timeout=90))

# poe.ninja type -> our category code. Only things that can be sacrificed to an Ultimatum.
CAT = {
    "Currency": "c", "Fragment": "f", "DivinationCard": "d", "Essence": "e",
    "UniqueWeapon": "u", "UniqueArmour": "u", "UniqueAccessory": "u", "UniqueFlask": "u",
    "UniqueJewel": "u", "UniqueMap": "u", "UniqueRelic": "u", "UniqueTincture": "u",
    "Fossil": "o", "Resonator": "o", "Scarab": "o", "Oil": "o", "DeliriumOrb": "o",
    "Incubator": "o", "Vial": "o", "Invitation": "o", "Tattoo": "o", "Omen": "o",
}
best = {}  # lowercase name -> (chaos, name, cat); keep the cheapest listing (baseline variant)
divine = 0.0
for ov in d.get("currencyOverviews", []) + d.get("itemOverviews", []):
    cat = CAT.get(ov["type"])
    if not cat:
        continue
    for ln in ov.get("lines", []):
        name, chaos = ln.get("name"), ln.get("chaos")
        if not name or not chaos or chaos <= 0:
            continue
        name = name.removeprefix("Foulborn ")
        if name == "Divine Orb":
            divine = chaos
        k = name.lower()
        if k not in best or chaos < best[k][0]:
            best[k] = (chaos, name, cat)
best.setdefault("chaos orb", (1.0, "Chaos Orb", "c"))
items = sorted(([n, round(c, 3), cat] for c, n, cat in best.values()), key=lambda r: -r[1])
out = {"league": league, "updated": int(time.time()), "divine": divine, "items": items}
json.dump(out, open("prices.json", "w"), separators=(",", ":"))
print("league", league, "divine", divine, "items", len(items))
