import os, json, random, secrets
from typing import Optional, Literal
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from dotenv import load_dotenv
load_dotenv()
import db, scoring, seed
CAPS = {"trauma", "icu", "cardiac", "stroke", "burns", "neuro", "paediatric"}
DISCLAIMER = ("SIMULATED DATA: hospital capacity, acceptance probability, traffic and monsoon zones are synthetic demo values. "
              "Decision support only: a human dispatcher must approve every dispatch; this tool never replaces clinical judgment or delays dispatch.")
app = FastAPI(title="ReadyFirst API", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "*").split(","), allow_methods=["*"], allow_headers=["*"])
@app.on_event("startup")
def start(): seed.seed()
def ev(case_id, typ, detail=""): db.run("INSERT INTO events(case_id,ts,type,detail) VALUES(?,?,?,?)", (case_id, seed.now().isoformat(timespec="seconds"), typ, detail))

class CaseIn(BaseModel):
    kind: Literal["trauma", "cardiac", "stroke", "burns", "paediatric", "other"] = "trauma"
    severity: Literal["critical", "serious", "moderate"] = "critical"
    lat: float = Field(ge=18.85, le=19.35); lng: float = Field(ge=72.75, le=73.05)
    label: str = Field("", max_length=80)
    needs: list[str] = Field(min_length=1)
    rain: Literal["none", "light", "heavy"] = "none"
    note: str = Field("", max_length=200, description="Operational note only. No patient names or identifiers.")
    @field_validator("needs")
    @classmethod
    def ok(cls, v):
        bad = set(v) - CAPS
        if bad: raise ValueError(f"unknown capabilities: {sorted(bad)}")
        return sorted(set(v))
class Ready(BaseModel):
    icu_free: Optional[int] = Field(None, ge=0, le=50); trauma_free: Optional[int] = Field(None, ge=0, le=50)
    beds_free: Optional[int] = Field(None, ge=0, le=500); load: Optional[float] = Field(None, ge=0, le=1)
    specialists: Optional[dict[str, bool]] = None
class AlertIn(BaseModel): hospital_id: int
class Respond(BaseModel):
    status: Literal["accepted", "declined"]
class Approve(BaseModel):
    hospital_id: int; dispatcher: str = Field(min_length=2, max_length=40); confirmed: bool

def get_case(cid):
    c = db.case(cid)
    if not c: raise HTTPException(404, "Case not found")
    return c
def declined(cid): return {a["hospital_id"] for a in db.q("SELECT hospital_id FROM alerts WHERE case_id=? AND status='declined'", (cid,))}
async def ranking(c):
    r, inel, nearest = await scoring.rank(c, db.hospitals(), declined(c["id"]))
    return dict(case=c, ranked=r, ineligible=inel, nearest_eligible_id=nearest, redirect_delay_min=scoring.REDIRECT_MIN,
                zones=scoring.ZONES, disclaimer=DISCLAIMER, simulated=True)
def new_case(d: CaseIn):
    cid = "RF-" + secrets.token_hex(3).upper()
    db.run("INSERT INTO cases(id,kind,severity,lat,lng,label,needs,rain,note,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
           (cid, d.kind, d.severity, d.lat, d.lng, d.label, json.dumps(d.needs), d.rain, d.note, "open", seed.now().isoformat(timespec="seconds")))
    ev(cid, "case_created", f"{d.kind}/{d.severity}, needs {d.needs}, rain={d.rain}"); return cid

@app.get("/api/health")
def health(): return {"ok": True, "disclaimer": DISCLAIMER}
@app.get("/api/hospitals")
def hospitals(): return db.hospitals()
@app.patch("/api/hospitals/{hid}/readiness")
def readiness(hid: int, d: Ready):
    h = db.hospital(hid)
    if not h: raise HTTPException(404, "Hospital not found")
    v = d.model_dump(exclude_none=True)
    if "specialists" in v: v["specialists"] = {**h["specialists"], **v["specialists"]}
    for k, x in v.items(): h[k] = x
    db.run("UPDATE hospitals SET icu_free=?,trauma_free=?,beds_free=?,load=?,specialists=?,updated_at=? WHERE id=?",
           (h["icu_free"], h["trauma_free"], h["beds_free"], h["load"], json.dumps(h["specialists"]), seed.now().isoformat(timespec="seconds"), hid))
    return db.hospital(hid)
@app.get("/api/cases")
def cases():
    rows = db.q("SELECT * FROM cases ORDER BY created DESC")
    for r in rows: r["needs"] = json.loads(r["needs"])
    return rows
@app.post("/api/cases", status_code=201)
def create_case(d: CaseIn): return db.case(new_case(d))
@app.get("/api/cases/{cid}")
def case_detail(cid: str):
    return dict(case=get_case(cid), events=db.q("SELECT * FROM events WHERE case_id=? ORDER BY id", (cid,)),
                alerts=db.q("SELECT * FROM alerts WHERE case_id=? ORDER BY id", (cid,)))
@app.get("/api/cases/{cid}/ranking")
async def case_ranking(cid: str): return await ranking(get_case(cid))
@app.post("/api/cases/{cid}/alerts", status_code=201)
async def send_alert(cid: str, d: AlertIn):
    c, h = get_case(cid), db.hospital(d.hospital_id)
    if not h: raise HTTPException(404, "Hospital not found")
    if c["status"] == "dispatched": raise HTTPException(409, "Case already dispatched")
    if any(n not in h["caps"] for n in c["needs"]): raise HTTPException(422, "Hospital is not clinically eligible")
    p = scoring.acceptance(h, c["needs"])[0]
    i = db.run("INSERT INTO alerts(case_id,hospital_id,status,sent,p_accept,source) VALUES(?,?,?,?,?,?)",
               (cid, d.hospital_id, "pending", seed.now().isoformat(timespec="seconds"), round(p, 2), "SIMULATED"))
    ev(cid, "pre_alert_sent", f"{h['name']} (simulated message, nothing transmitted)"); return db.q("SELECT * FROM alerts WHERE id=?", (i,), one=True)
def finish(aid, status):
    a = db.q("SELECT * FROM alerts WHERE id=?", (aid,), one=True)
    if not a: raise HTTPException(404, "Alert not found")
    if a["status"] != "pending": raise HTTPException(409, "Alert already answered")
    db.run("UPDATE alerts SET status=?,responded=? WHERE id=?", (status, seed.now().isoformat(timespec="seconds"), aid))
    h = db.hospital(a["hospital_id"]); ev(a["case_id"], f"hospital_{status}", h["name"] + (" - reroute recommended" if status == "declined" else ""))
    return db.q("SELECT * FROM alerts WHERE id=?", (aid,), one=True)
@app.post("/api/alerts/{aid}/respond")
def respond(aid: int, d: Respond): return finish(aid, d.status)
@app.post("/api/alerts/{aid}/simulate")
def simulate(aid: int):
    a = db.q("SELECT * FROM alerts WHERE id=?", (aid,), one=True)
    if not a: raise HTTPException(404, "Alert not found")
    return finish(aid, "accepted" if random.Random(aid * 7919).random() < a["p_accept"] else "declined")
@app.get("/api/alerts")
def alerts():
    return db.q("SELECT a.*,h.name hospital FROM alerts a JOIN hospitals h ON h.id=a.hospital_id ORDER BY a.id DESC")
@app.post("/api/cases/{cid}/approve")
async def approve(cid: str, d: Approve):
    c = get_case(cid)
    if not d.confirmed: raise HTTPException(422, "Dispatcher confirmation is required")
    if c["status"] == "dispatched": raise HTTPException(409, "Case already dispatched")
    r = await ranking(c); by = {x["id"]: x for x in r["ranked"]}
    if d.hospital_id not in by: raise HTTPException(409, "Hospital is ineligible or declined; choose another")
    ch, nr = by[d.hospital_id], by[r["nearest_eligible_id"]]
    db.run("UPDATE cases SET status='dispatched',hospital_id=?,dispatcher=?,chosen_ett=?,nearest_ett=?,nearest_hospital_id=?,saved_min=? WHERE id=?",
           (d.hospital_id, d.dispatcher, ch["ett"], nr["ett"], nr["id"], round(nr["ett"] - ch["ett"], 1), cid))
    ev(cid, "dispatch_approved", f"{d.dispatcher} approved {ch['name']} (ETT {ch['ett']} min)"); return db.case(cid)
@app.get("/api/analytics")
def analytics():
    cs, al = db.q("SELECT * FROM cases"), db.q("SELECT a.status,h.name FROM alerts a JOIN hospitals h ON h.id=a.hospital_id")
    d = [c for c in cs if c["status"] == "dispatched"]; ans = [a for a in al if a["status"] != "pending"]
    per = {}
    for c in d: n = db.hospital(c["hospital_id"])["name"]; per[n] = per.get(n, 0) + 1
    return dict(cases=len(cs), dispatched=len(d), alerts=len(al), accept_rate=round(sum(a["status"] == "accepted" for a in ans) / len(ans), 2) if ans else None,
                declines=sum(a["status"] == "declined" for a in al), avg_ett=round(sum(c["chosen_ett"] for c in d) / len(d), 1) if d else None,
                not_nearest=sum(c["hospital_id"] != c["nearest_hospital_id"] for c in d),
                avg_saved_vs_nearest=round(sum(c["saved_min"] for c in d) / len(d), 1) if d else None, per_hospital=per, simulated=True)
@app.post("/api/demo/kurla", status_code=201)
def demo():
    c = new_case(CaseIn(kind="trauma", severity="critical", lat=19.0728, lng=72.8826, label="Kurla Station (demo)",
                        needs=["trauma", "icu"], rain="heavy", note="DEMO: road-traffic trauma during heavy rain"))
    return db.case(c)
@app.post("/api/demo/reset")
def reset(): seed.seed(force=True); return {"ok": True}
