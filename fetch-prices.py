#!/usr/bin/env python3
"""Build prices.json from poe.ninja (PoE1). Usage: fetch-prices.py [league]"""
import html, json, sys, time, urllib.parse, urllib.request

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
UA = {"User-Agent": "poe-ulti-pricer/0.1 (github.com/shatteredeagle/poe-ulti-pricer)"}


def restricted_names():
    """Items that cannot drop as generic loot (boss / area / monster specific, or drops disabled).
    Ultimatum REWARDS only roll generic drop-pool items; sacrifices are not limited this way
    (observed: restricted cards such as Eldritch Perfection are asked for as sacrifices)."""
    names, offset = set(), 0
    where = "is_drop_restricted=1 OR drop_enabled=0"
    while True:
        q = urllib.parse.urlencode({"action": "cargoquery", "format": "json", "tables": "items", "fields": "name",
                                    "where": where, "limit": 500, "offset": offset})
        resp = json.load(urllib.request.urlopen(urllib.request.Request("https://www.poewiki.net/w/api.php?" + q, headers=UA), timeout=60))
        if "error" in resp:
            raise RuntimeError(resp["error"].get("info", "wiki error"))
        rows = resp["cargoquery"]
        for r in rows:
            names.add(html.unescape(r["title"]["name"]).lower())
        if len(rows) < 500:
            return names
        offset += 500
        time.sleep(1)


try:
    RESTRICTED = restricted_names()
except Exception as e:  # wiki down: keep going unfiltered rather than fail the price refresh
    print("restricted-drop lookup failed:", e, file=sys.stderr)
    RESTRICTED = set()

try:
    EXTRA = {ln.strip().lower() for ln in open("exclude-extra.txt", encoding="utf8") if ln.strip() and not ln.startswith("#")}
except FileNotFoundError:
    EXTRA = set()


def is_restricted(k):
    return k in RESTRICTED or k in EXTRA or k.startswith("replica ")  # replicas are Grand Heist only


def stack_sizes():
    """Stack size per currency / divination card from the wiki (needed for the doubling rules)."""
    out, offset = {}, 0
    while True:
        q = urllib.parse.urlencode({"action": "cargoquery", "format": "json", "tables": "items,stackables",
                                    "join_on": "items._pageID=stackables._pageID", "fields": "items.name,stackables.stack_size",
                                    "where": "items.class IN ('Currency Item','Divination Card','Stackable Currency')", "limit": 500, "offset": offset})
        resp = json.load(urllib.request.urlopen(urllib.request.Request("https://www.poewiki.net/w/api.php?" + q, headers=UA), timeout=60))
        if "error" in resp:
            raise RuntimeError(resp["error"].get("info", "wiki error"))
        for r in resp["cargoquery"]:
            t = r["title"]
            if t.get("stack size"):
                out[html.unescape(t["name"]).lower()] = int(t["stack size"])
        if len(resp["cargoquery"]) < 500:
            return out
        offset += 500
        time.sleep(1)


try:
    STACK = stack_sizes()
except Exception as e:
    print("stack-size lookup failed:", e, file=sys.stderr)
    STACK = {}
try:
    POOL = json.load(open("pool-uniques.json", encoding="utf8"))["uniques"]
except FileNotFoundError:
    POOL = {}
POOL_LC = {k.lower(): v for k, v in POOL.items()}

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
            best[k] = (chaos, name, cat, 1 if is_restricted(k) else 0, STACK.get(k, 0), 1 if k in POOL_LC else 0)
best.setdefault("chaos orb", (1.0, "Chaos Orb", "c", 0, STACK.get("chaos orb", 20), 0))
items = sorted(([n, round(c, 3), cat, r, stack, pool] for c, n, cat, r, stack, pool in best.values()), key=lambda r: -r[1])
out = {"league": league, "updated": int(time.time()), "divine": divine, "items": items}
json.dump(out, open("prices.json", "w"), separators=(",", ":"))
print("league", league, "divine", divine, "items", len(items), "flagged drop-restricted:", sum(r[3] for r in items), "with stack size:", sum(1 for r in items if r[4]), "in unique pool:", sum(r[5] for r in items))
