import json, datetime as dt
import db
def now(): return dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
ALL = ["trauma", "icu", "cardiac", "stroke", "burns", "neuro", "paediatric"]
def sp(caps, off=()): return {c: c not in off for c in caps}
# name, area, lat, lng, caps, specialists, icu, trauma, beds, load, data age (min)  -- ALL SIMULATED CAPACITY
H = [
 ("Bhabha Hospital (Kurla)", "Kurla", 19.0640, 72.8840, ["paediatric"], sp(["paediatric"]), 0, 0, 6, .70, 15),
 ("Rajawadi Hospital", "Ghatkopar", 19.0795, 72.9086, ["trauma","icu","burns"], sp(["trauma","icu","burns"], ["trauma"]), 0, 1, 4, .90, 12),
 ("LTMG Sion Hospital", "Sion", 19.0369, 72.8606, ["trauma","icu","neuro","burns","stroke"], sp(["trauma","icu","neuro","burns","stroke"]), 3, 2, 12, .55, 4),
 ("KEM Hospital", "Parel", 19.0023, 72.8417, ["trauma","icu","neuro","burns","stroke","cardiac","paediatric"], sp(ALL), 2, 1, 9, .60, 9),
 ("Lilavati Hospital", "Bandra", 19.0509, 72.8294, ["trauma","icu","cardiac","stroke"], sp(["trauma","icu","cardiac","stroke"]), 4, 2, 10, .40, 6),
 ("Fortis Hospital Mulund", "Mulund", 19.1620, 72.9560, ["trauma","icu","cardiac","stroke","neuro"], sp(["trauma","icu","cardiac","stroke","neuro"]), 2, 1, 7, .50, 20),
 ("Nanavati Hospital", "Vile Parle", 19.0980, 72.8400, ["trauma","icu","cardiac","stroke"], sp(["trauma","icu","cardiac","stroke"], ["stroke"]), 1, 1, 5, .45, 3),
]
def seed(force=False):
    db.init()
    if force:
        for t in ("hospitals", "cases", "alerts", "events"): db.run(f"DELETE FROM {t}")
    if db.q("SELECT COUNT(*) n FROM hospitals", one=True)["n"]: return
    for i, h in enumerate(H, 1):
        ts = (now() - dt.timedelta(minutes=h[10])).isoformat(timespec="seconds")
        db.run("INSERT INTO hospitals VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
               (i, h[0], h[1], h[2], h[3], json.dumps(h[4]), json.dumps(h[5]), h[6], h[7], h[8], h[9], ts))
