import sqlite3, json, os
DB = os.getenv("DATABASE_PATH", "readyfirst.db")
SCHEMA = """
CREATE TABLE IF NOT EXISTS hospitals(id INTEGER PRIMARY KEY, name TEXT, area TEXT, lat REAL, lng REAL,
  caps TEXT, specialists TEXT, icu_free INT, trauma_free INT, beds_free INT, load REAL, updated_at TEXT);
CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY, kind TEXT, severity TEXT, lat REAL, lng REAL, label TEXT,
  needs TEXT, rain TEXT, note TEXT, status TEXT, created TEXT, hospital_id INT, dispatcher TEXT,
  chosen_ett REAL, nearest_ett REAL, nearest_hospital_id INT, saved_min REAL);
CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT, hospital_id INT,
  status TEXT, sent TEXT, responded TEXT, p_accept REAL, source TEXT);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT, ts TEXT, type TEXT, detail TEXT);
"""
def conn():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row; return c
def init():
    c = conn(); c.executescript(SCHEMA); c.commit(); c.close()
def run(sql, args=()):
    c = conn(); cur = c.execute(sql, args); c.commit(); i = cur.lastrowid; c.close(); return i
def q(sql, args=(), one=False):
    c = conn(); rows = [dict(r) for r in c.execute(sql, args).fetchall()]; c.close()
    return (rows[0] if rows else None) if one else rows
def _h(r):
    r["caps"] = json.loads(r["caps"]); r["specialists"] = json.loads(r["specialists"]); return r
def hospitals(): return [_h(r) for r in q("SELECT * FROM hospitals ORDER BY id")]
def hospital(i):
    r = q("SELECT * FROM hospitals WHERE id=?", (i,), one=True); return _h(r) if r else None
def case(i):
    r = q("SELECT * FROM cases WHERE id=?", (i,), one=True)
    if r: r["needs"] = json.loads(r["needs"])
    return r
