import math, asyncio, os, datetime as dt
import httpx
OSRM = os.getenv("OSRM_URL", "https://router.project-osrm.org")
REDIRECT_MIN = float(os.getenv("REDIRECT_DELAY_MIN", "20"))
# ILLUSTRATIVE monsoon zones (simulated, not official BMC data)
ZONES = [
 dict(name="Kurla LBS Road / Station", lat=19.0722, lng=72.8795, radius=600, penalty=.35),
 dict(name="Sion Circle / Hindmata", lat=19.0385, lng=72.8635, radius=600, penalty=.30),
 dict(name="Milan Subway, Santacruz", lat=19.0770, lng=72.8445, radius=500, penalty=.55),
 dict(name="Andheri Subway", lat=19.1180, lng=72.8430, radius=500, penalty=.55),
 dict(name="Dadar TT", lat=19.0195, lng=72.8440, radius=700, penalty=.45),
 dict(name="Chembur Naka", lat=19.0650, lng=72.8990, radius=500, penalty=.30),
]
RAIN = {"none": 0, "light": .5, "heavy": 1.0}
def hav(a, b, c, d):
    p = math.radians; x = math.sin(p(c - a) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(d - b) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(x))
def zones_hit(pts):
    hit = {}
    for (a, b), (c, d) in zip(pts, pts[1:]):
        n = max(1, int(hav(a, b, c, d) / .1))
        for k in range(n + 1):
            la, lo = a + (c - a) * k / n, b + (d - b) * k / n
            for z in ZONES:
                if hav(la, lo, z["lat"], z["lng"]) * 1000 <= z["radius"]: hit[z["name"]] = z
    return list(hit.values())
def traffic_factor():  # simulated time-of-day congestion (IST)
    h = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=5, minutes=30)).hour
    return 1.3 if (8 <= h < 11 or 17 <= h < 21) else 1.1
async def route_options(client, src, dst, rain):
    lvl = RAIN.get(rain, 0); routes, source = [], "osrm"
    try:
        r = await client.get(f"{OSRM}/route/v1/driving/{src[1]},{src[0]};{dst[1]},{dst[0]}",
                             params=dict(alternatives="true", overview="simplified", geometries="geojson"))
        r.raise_for_status()
        for x in r.json()["routes"][:3]:
            routes.append(dict(coords=[[la, lo] for lo, la in x["geometry"]["coordinates"]], base=x["duration"] / 60, km=x["distance"] / 1000))
    except Exception:
        source = "estimate"
        km = hav(*src, *dst) * 1.4
        routes = [dict(coords=[list(src), list(dst)], base=km / 28 * 60, km=km)]
    out = []
    for i, r in enumerate(routes):
        zs = zones_hit(r["coords"]); pen = sum(z["penalty"] for z in zs) * lvl
        eta = r["base"] * traffic_factor() * (1 + .12 * lvl) * (1 + pen)
        out.append(dict(coords=r["coords"], km=round(r["km"], 1), base_min=round(r["base"], 1), eta=round(eta, 1),
                        zones=[z["name"] for z in zs], source=source))
    return sorted(out, key=lambda x: x["eta"])
def acceptance(h, needs):
    p, why = .95, []
    for n in needs:
        if not h["specialists"].get(n, False): p *= .35; why.append(f"{n} specialist not confirmed")
    if "icu" in needs and h["icu_free"] <= 0: p *= .4; why.append("no ICU bed free")
    if "trauma" in needs and h["trauma_free"] <= 0: p *= .5; why.append("no trauma bay free")
    p *= 1 - .35 * h["load"]
    if h["load"] >= .8: why.append(f"high load ({round(h['load']*100)}%)")
    age = (dt.datetime.now(dt.timezone.utc).replace(tzinfo=None) - dt.datetime.fromisoformat(h["updated_at"])).total_seconds() / 60
    conf = max(.3, 1 - age / 90)  # stale data pulls estimate toward 50/50
    p = p * conf + .5 * (1 - conf)
    if age > 30: why.append(f"data {round(age)} min old")
    return min(.97, max(.05, p)), round(conf, 2), round(age), why
async def rank(case, hospitals, declined=()):
    needs, elig, inel = case["needs"], [], []
    for h in hospitals:
        d = round(hav(case["lat"], case["lng"], h["lat"], h["lng"]), 1)
        miss = [n for n in needs if n not in h["caps"]]
        base = dict(id=h["id"], name=h["name"], area=h["area"], lat=h["lat"], lng=h["lng"], straight_km=d)
        if miss: inel.append({**base, "reason": "Lacks " + ", ".join(miss)})
        elif h["id"] in declined: inel.append({**base, "reason": "Declined pre-alert"})
        else: elig.append((h, base))
    async with httpx.AsyncClient(timeout=4) as c:
        routes = await asyncio.gather(*[route_options(c, (case["lat"], case["lng"]), (h["lat"], h["lng"]), case["rain"]) for h, _ in elig])
    out = []
    for (h, base), r in zip(elig, routes):
        p, conf, age, why = acceptance(h, needs); best = r[0]
        out.append({**base, "eta": best["eta"], "route": best, "alts": r[1:], "p_accept": round(p, 2), "p_reject": round(1 - p, 2),
                    "confidence": conf, "data_age_min": age, "ett": round(best["eta"] + (1 - p) * REDIRECT_MIN, 1), "risks": why,
                    "icu_free": h["icu_free"], "trauma_free": h["trauma_free"], "beds_free": h["beds_free"], "load": h["load"],
                    "specialists": h["specialists"], "simulated": True})
    nearest = min(out, key=lambda x: x["straight_km"])["id"] if out else None
    out.sort(key=lambda x: x["ett"])
    for i, o in enumerate(out, 1): o["rank"] = i; o["is_nearest_eligible"] = o["id"] == nearest
    return out, sorted(inel, key=lambda x: x["straight_km"]), nearest
