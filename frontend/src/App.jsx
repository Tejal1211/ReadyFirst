import {useEffect, useState, useCallback} from "react";
import {api} from "./api"; import MapView from "./MapView";
const NEEDS = ["trauma", "icu", "cardiac", "stroke", "burns", "neuro", "paediatric"];
const KIND_NEEDS = {trauma: ["trauma", "icu"], cardiac: ["cardiac", "icu"], stroke: ["stroke", "neuro"], burns: ["burns", "icu"], paediatric: ["paediatric"], other: ["icu"]};
const PLACES = {"Kurla Station": [19.0728, 72.8826], "Dadar": [19.0178, 72.8478], "Andheri East": [19.1136, 72.8697], "Bandra": [19.0596, 72.8295], "Ghatkopar": [19.0860, 72.9081]};
const PAGES = [["dashboard", "Dashboard"], ["new", "New case"], ["hospitals", "Hospital network"], ["routing", "Live routing"], ["alerts", "Alerts"], ["analytics", "Analytics"]];
const pct = x => Math.round(x * 100) + "%";
const Card = ({children, className = ""}) => <div className={"rounded-xl border border-white/10 bg-navy-800/70 p-4 " + className}>{children}</div>;
const Sim = () => <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-xs text-amber-300">Simulated</span>;
const Stat = ({label, value, hint}) => <Card><div className="text-sm text-slate-400">{label}</div><div className="font-display text-3xl text-teal-300">{value}</div><div className="text-xs text-slate-500">{hint}</div></Card>;
const H1 = ({children, right}) => <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h1 className="font-display text-2xl text-white">{children}</h1>{right}</div>;

export default function App() {
  const [page, setPage] = useState("dashboard"), [cases, setCases] = useState([]), [hospitals, setHospitals] = useState([]), [alerts, setAlerts] = useState([]);
  const [stats, setStats] = useState(null), [cid, setCid] = useState(null), [rank, setRank] = useState(null), [toast, setToast] = useState(""), [offline, setOffline] = useState(false);
  const say = m => { setToast(m); setTimeout(() => setToast(""), 4000); };
  const refresh = useCallback(async () => {
    try {
      const [c, h, a, s] = await Promise.all([api("/cases"), api("/hospitals"), api("/alerts"), api("/analytics")]);
      setCases(c); setHospitals(h); setAlerts(a); setStats(s); setOffline(false);
      if (cid) setRank(await api(`/cases/${cid}/ranking`));
    } catch (e) { setOffline(true); }
  }, [cid]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 20000); return () => clearInterval(t); }, [refresh]);
  const act = async fn => { try { await fn(); await refresh(); } catch (e) { say(e.message); } };
  const open = id => { setCid(id); setRank(null); setPage("routing"); };
  const ctx = {cases, hospitals, alerts, stats, cid, rank, act, say, open, refresh, setPage};
  return <div className="min-h-screen md:flex">
    <aside className="border-b border-white/10 bg-navy-900 md:min-h-screen md:w-56 md:border-b-0 md:border-r">
      <div className="px-4 py-4"><div className="font-display text-xl text-white">Ready<span className="text-teal-400">First</span></div><div className="text-xs text-slate-400">Hospital readiness &amp; routing · Mumbai</div></div>
      <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col">{PAGES.map(([k, l]) =>
        <button key={k} onClick={() => setPage(k)} className={"whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm " + (page === k ? "bg-teal-500/15 text-teal-300" : "hover:bg-white/5")}>{l}</button>)}</nav>
    </aside>
    <main className="min-w-0 flex-1 p-4 md:p-6">
      <div className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
        Simulated data: hospital capacity, acceptance odds, traffic and monsoon zones are demo values, not live feeds. Decision support only. A dispatcher must approve every dispatch, and dispatch must never wait on this tool. Use temporary case IDs; never enter patient identifiers.</div>
      {offline && <div className="mb-4 rounded-lg bg-red-500/15 p-3 text-sm text-red-300">Cannot reach the API. Start the backend (uvicorn main:app --port 8000), then this page reconnects automatically.</div>}
      {page === "dashboard" && <Dashboard {...ctx}/>}{page === "new" && <NewCase {...ctx}/>}{page === "hospitals" && <Hospitals {...ctx}/>}
      {page === "routing" && <Routing {...ctx}/>}{page === "alerts" && <Alerts {...ctx}/>}{page === "analytics" && <Analytics {...ctx}/>}
    </main>
    {toast && <div role="alert" className="fixed bottom-4 right-4 max-w-sm rounded-lg bg-red-500 px-4 py-3 text-sm text-white shadow-lg">{toast}</div>}
  </div>;
}

function Dashboard({cases, hospitals, alerts, stats, open, act, setPage}) {
  const active = cases.filter(c => c.status === "open"), pend = alerts.filter(a => a.status === "pending");
  const demo = () => act(async () => { const c = await api("/demo/kurla", {method: "POST"}); open(c.id); });
  return <><H1 right={<button className="btn-p" onClick={demo}>Run Kurla monsoon trauma demo</button>}>Dispatcher dashboard</H1>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Open cases" value={active.length} hint="awaiting dispatcher decision"/><Stat label="Pending pre-alerts" value={pend.length} hint="simulated"/>
      <Stat label="Hospitals tracked" value={hospitals.length} hint="simulated readiness"/><Stat label="Avg time to treatment" value={stats?.avg_ett ? stats.avg_ett + " min" : "–"} hint="approved cases"/></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card><h2 className="mb-2 font-display text-white">Case history</h2>{cases.length === 0 && <p className="text-sm text-slate-400">No cases yet. <button className="text-teal-300 underline" onClick={() => setPage("new")}>Create a case</button> or run the demo.</p>}
        <div className="max-h-80 space-y-2 overflow-auto">{cases.map(c => <button key={c.id} onClick={() => open(c.id)} className="flex w-full items-center justify-between rounded-lg bg-navy-900 px-3 py-2 text-left text-sm hover:bg-navy-700">
          <span><b className="text-white">{c.id}</b> · {c.kind} · {c.label || "custom location"}<br/><span className="text-xs text-slate-400">needs {c.needs.join(", ")} · rain {c.rain}</span></span>
          <span className={"rounded px-2 py-0.5 text-xs " + (c.status === "dispatched" ? "bg-teal-500/20 text-teal-300" : "bg-amber-400/20 text-amber-300")}>{c.status}</span></button>)}</div></Card>
      <Card><h2 className="mb-2 flex items-center gap-2 font-display text-white">Hospital status <Sim/></h2><div className="space-y-2">{hospitals.map(h => <div key={h.id} className="flex items-center justify-between rounded-lg bg-navy-900 px-3 py-2 text-sm">
        <span>{h.name}<br/><span className="text-xs text-slate-400">ICU {h.icu_free} · trauma {h.trauma_free} · load {pct(h.load)}</span></span><Fresh ts={h.updated_at}/></div>)}</div></Card></div></>;
}
function Fresh({ts}) {
  const m = Math.round((Date.now() - new Date(ts + "Z")) / 60000), c = m < 15 ? "text-teal-300" : m < 30 ? "text-amber-300" : "text-red-300";
  return <span className={"text-xs " + c}>updated {m} min ago</span>;
}

function NewCase({act, open}) {
  const [f, setF] = useState({kind: "trauma", severity: "critical", place: "Kurla Station", lat: 19.0728, lng: 72.8826, needs: ["trauma", "icu"], rain: "heavy", note: ""});
  const set = (k, v) => setF(p => ({...p, [k]: v}));
  const submit = e => { e.preventDefault(); act(async () => { const c = await api("/cases", {method: "POST", body: {kind: f.kind, severity: f.severity, lat: +f.lat, lng: +f.lng, label: f.place, needs: f.needs, rain: f.rain, note: f.note}}); open(c.id); }); };
  const L = ({t, children}) => <label className="block text-sm"><span className="mb-1 block text-slate-400">{t}</span>{children}</label>;
  return <><H1>Create emergency case</H1><form onSubmit={submit} className="grid max-w-3xl gap-4 sm:grid-cols-2">
    <L t="Emergency type"><select className="inp" value={f.kind} onChange={e => {set("kind", e.target.value); set("needs", KIND_NEEDS[e.target.value]);}}>{Object.keys(KIND_NEEDS).map(k => <option key={k}>{k}</option>)}</select></L>
    <L t="Severity"><select className="inp" value={f.severity} onChange={e => set("severity", e.target.value)}>{["critical", "serious", "moderate"].map(k => <option key={k}>{k}</option>)}</select></L>
    <L t="Incident location"><select className="inp" value={f.place} onChange={e => {set("place", e.target.value); const p = PLACES[e.target.value]; if (p) {set("lat", p[0]); set("lng", p[1]);}}}>{Object.keys(PLACES).map(k => <option key={k}>{k}</option>)}<option>Custom coordinates</option></select></L>
    <L t="Weather"><select className="inp" value={f.rain} onChange={e => set("rain", e.target.value)}><option value="none">No rain</option><option value="light">Light rain</option><option value="heavy">Heavy rain (monsoon)</option></select></L>
    <L t="Latitude"><input className="inp" type="number" step="any" value={f.lat} onChange={e => {set("lat", e.target.value); set("place", "Custom coordinates");}}/></L>
    <L t="Longitude"><input className="inp" type="number" step="any" value={f.lng} onChange={e => {set("lng", e.target.value); set("place", "Custom coordinates");}}/></L>
    <div className="sm:col-span-2"><span className="mb-1 block text-sm text-slate-400">Required hospital capabilities</span><div className="flex flex-wrap gap-2">{NEEDS.map(n =>
      <button type="button" key={n} onClick={() => set("needs", f.needs.includes(n) ? f.needs.filter(x => x !== n) : [...f.needs, n])} className={"rounded-full border px-3 py-1 text-sm " + (f.needs.includes(n) ? "border-teal-400 bg-teal-500/20 text-teal-300" : "border-white/15")}>{n}</button>)}</div></div>
    <div className="sm:col-span-2"><L t="Operational note (no patient names or identifiers)"><input className="inp" maxLength={200} value={f.note} onChange={e => set("note", e.target.value)}/></L></div>
    <div className="sm:col-span-2"><button className="btn-p" disabled={!f.needs.length}>Rank hospitals</button><span className="ml-3 text-xs text-slate-400">A temporary case ID is generated. Dispatch stays your decision.</span></div></form></>;
}

function Hospitals({hospitals, act}) {
  const patch = (h, body) => act(() => api(`/hospitals/${h.id}/readiness`, {method: "PATCH", body}));
  const Step = ({h, k, label}) => <span className="inline-flex items-center gap-1 text-xs">{label}
    <button aria-label={"decrease " + k} className="btn-s !px-2 !py-0" onClick={() => patch(h, {[k]: Math.max(0, h[k] - 1)})}>−</button><b className="w-4 text-center text-white">{h[k]}</b>
    <button aria-label={"increase " + k} className="btn-s !px-2 !py-0" onClick={() => patch(h, {[k]: h[k] + 1})}>+</button></span>;
  return <><H1 right={<Sim/>}>Hospital network</H1><p className="mb-3 text-sm text-slate-400">Change readiness to see ranking and rerouting respond. Edits stamp fresh data.</p>
    <div className="grid gap-3 lg:grid-cols-2">{hospitals.map(h => <Card key={h.id}><div className="flex justify-between"><div><div className="font-medium text-white">{h.name}</div><div className="text-xs text-slate-400">{h.area}</div></div><Fresh ts={h.updated_at}/></div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2"><Step h={h} k="icu_free" label="ICU free"/><Step h={h} k="trauma_free" label="Trauma bays"/><Step h={h} k="beds_free" label="Beds"/></div>
      <div className="mt-3 flex items-center gap-2 text-xs">Load {pct(h.load)}<input aria-label="load" type="range" min="0" max="100" value={h.load * 100} onChange={e => patch(h, {load: e.target.value / 100})} className="accent-teal-400"/></div>
      <div className="mt-3 flex flex-wrap gap-1.5">{h.caps.map(c => <button key={c} title="Toggle specialist on duty" onClick={() => patch(h, {specialists: {[c]: !h.specialists[c]}})}
        className={"rounded-full px-2.5 py-0.5 text-xs " + (h.specialists[c] ? "bg-teal-500/20 text-teal-300" : "bg-red-500/20 text-red-300 line-through")}>{c}</button>)}</div>
      <div className="mt-1 text-xs text-slate-500">Capability chips: click to toggle specialist availability.</div></Card>)}</div></>;
}

function Routing({rank, cid, cases, act, open, alerts, setPage}) {
  const [sel, setSel] = useState(null), [who, setWho] = useState(""), [ok, setOk] = useState(false);
  useEffect(() => { if (rank?.ranked.length && !rank.ranked.find(h => h.id === sel)) setSel(rank.ranked[0].id); }, [rank]);
  if (!cid) return <><H1>Live routing</H1><Card><p className="text-sm text-slate-400">Open a case from the dashboard or create one.</p>
    <div className="mt-2 flex flex-wrap gap-2">{cases.slice(0, 5).map(c => <button key={c.id} className="btn-s" onClick={() => open(c.id)}>{c.id}</button>)}<button className="btn-p" onClick={() => setPage("new")}>New case</button></div></Card></>;
  if (!rank) return <p className="text-slate-400">Calculating routes…</p>;
  const c = rank.case, best = rank.ranked[0], nearest = rank.ranked.find(h => h.is_nearest_eligible), h = rank.ranked.find(x => x.id === sel);
  const my = alerts.filter(a => a.case_id === c.id), alert = h && my.filter(a => a.hospital_id === h.id).slice(-1)[0], dec = my.filter(a => a.status === "declined");
  const done = c.status === "dispatched";
  return <><H1 right={<span className="text-sm text-slate-400">Case <b className="text-white">{c.id}</b> · needs {c.needs.join(" + ")} · rain {c.rain}</span>}>Live routing</H1>
    {dec.length > 0 && !done && <div className="mb-3 rounded-lg bg-amber-400/15 p-3 text-sm text-amber-200">Reroute: {dec.length} hospital(s) declined. Next best eligible option: <b>{best?.name}</b> (ETT {best?.ett} min). Review and approve.</div>}
    {best && nearest && best.id !== nearest.id && <div className="mb-3 rounded-lg border border-teal-400/30 bg-teal-500/10 p-3 text-sm text-teal-100">
      <b>Best option is not the nearest.</b> {nearest.name} is the closest eligible hospital (ETA {nearest.eta} min) but expected time to treatment is {nearest.ett} min because {nearest.risks.join(", ") || "rejection risk"} give a {pct(nearest.p_reject)} chance of redirect. {best.name} reaches treatment in about {best.ett} min, saving about {(nearest.ett - best.ett).toFixed(1)} min.</div>}
    <div className="grid gap-4 xl:grid-cols-5"><div className="xl:col-span-3"><MapView data={rank} selId={sel} onPick={setSel}/>
      <p className="mt-1 text-xs text-slate-500">Teal route = recommended; dashed = alternatives; red circles = simulated monsoon risk zones. Routes via OSRM; if unreachable, ETA is a labelled estimate.</p></div>
      <div className="space-y-2 xl:col-span-2"><div className="text-xs text-slate-400">ETT = ETA + P(rejection) × {rank.redirect_delay_min} min redirect delay · <Sim/></div>
        {rank.ranked.map(x => <button key={x.id} onClick={() => setSel(x.id)} className={"w-full rounded-xl border p-3 text-left " + (x.id === sel ? "border-teal-400 bg-teal-500/10" : "border-white/10 bg-navy-800/70")}>
          <div className="flex items-start justify-between"><span className="text-white"><b className="mr-2 text-teal-300">#{x.rank}</b>{x.name}</span><span className="font-display text-lg text-teal-300">{x.ett}<span className="text-xs text-slate-400"> min ETT</span></span></div>
          <div className="mt-1 grid grid-cols-3 gap-1 text-xs text-slate-400"><span>ETA {x.eta} min{x.route.source === "estimate" ? "*" : ""}</span><span>accept {pct(x.p_accept)}</span><span>data conf {pct(x.confidence)}</span></div>
          <div className="mt-1 text-xs text-slate-500">ICU {x.icu_free} · trauma {x.trauma_free} · {x.data_age_min} min old{x.is_nearest_eligible ? " · nearest eligible" : ""}</div>
          {(x.risks.length > 0 || x.route.zones.length > 0) && <div className="mt-1 text-xs text-amber-300">{[...x.risks, ...x.route.zones.map(z => "route crosses " + z)].join("; ")}</div>}</button>)}
        {rank.ineligible.map(x => <div key={x.id} className="rounded-xl border border-white/5 px-3 py-2 text-xs text-slate-500">{x.name} · {x.straight_km} km · <span className="text-red-300">ineligible: {x.reason}</span></div>)}
        <p className="text-xs text-slate-500">*Fallback estimate (routing service unreachable).</p></div></div>
    {h && <Card className="mt-4"><h2 className="font-display text-white">Selected: {h.name}</h2>
      <div className="mt-2 text-sm text-slate-400">Pre-alert status: <b className={alert?.status === "accepted" ? "text-teal-300" : alert?.status === "declined" ? "text-red-300" : "text-amber-300"}>{alert ? alert.status + " (simulated)" : "not sent"}</b></div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-s" disabled={done || (alert && alert.status === "pending")} onClick={() => act(() => api(`/cases/${c.id}/alerts`, {method: "POST", body: {hospital_id: h.id}}))}>Send pre-alert</button>
        {alert?.status === "pending" && <><button className="btn-s" onClick={() => act(() => api(`/alerts/${alert.id}/simulate`, {method: "POST"}))}>Simulate hospital reply</button>
          <button className="btn-s" onClick={() => act(() => api(`/alerts/${alert.id}/respond`, {method: "POST", body: {status: "accepted"}}))}>Record accept</button>
          <button className="btn-s" onClick={() => act(() => api(`/alerts/${alert.id}/respond`, {method: "POST", body: {status: "declined"}}))}>Record decline</button></>}</div>
      <div className="mt-4 border-t border-white/10 pt-3">{done ? <p className="text-sm text-teal-300">Dispatch approved by {c.dispatcher}. Chosen ETT {c.chosen_ett} min vs nearest-eligible {c.nearest_ett} min.</p> :
        <div className="flex flex-wrap items-center gap-3"><input className="inp !w-44" placeholder="Dispatcher name" value={who} onChange={e => setWho(e.target.value)}/>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)}/> I approve dispatch to this hospital</label>
          <button className="btn-p" disabled={!ok || who.length < 2} onClick={() => act(() => api(`/cases/${c.id}/approve`, {method: "POST", body: {hospital_id: h.id, dispatcher: who, confirmed: ok}}))}>Approve dispatch</button>
          <span className="text-xs text-slate-500">Never wait for a hospital reply to start moving. Recommendations are advisory.</span></div>}</div></Card>}</>;
}

function Alerts({alerts, act}) {
  return <><H1 right={<Sim/>}>Pre-alerts</H1><p className="mb-3 text-sm text-slate-400">No real message is sent anywhere. Responses are simulated or recorded by the dispatcher.</p>
    <div className="space-y-2">{alerts.length === 0 && <Card><p className="text-sm text-slate-400">No alerts yet. Send one from Live routing.</p></Card>}
      {alerts.map(a => <Card key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span><b className="text-white">{a.case_id}</b> → {a.hospital}<br/><span className="text-xs text-slate-400">sent {a.sent} · predicted accept {pct(a.p_accept)}</span></span>
        <span className="flex items-center gap-2"><b className={a.status === "accepted" ? "text-teal-300" : a.status === "declined" ? "text-red-300" : "text-amber-300"}>{a.status}</b>
          {a.status === "pending" && <><button className="btn-s" onClick={() => act(() => api(`/alerts/${a.id}/respond`, {method: "POST", body: {status: "accepted"}}))}>Accept</button><button className="btn-s" onClick={() => act(() => api(`/alerts/${a.id}/respond`, {method: "POST", body: {status: "declined"}}))}>Decline</button></>}</span></Card>)}</div></>;
}

function Analytics({stats, cases, hospitals, act}) {
  if (!stats) return null; const per = Object.entries(stats.per_hospital), mx = Math.max(1, ...per.map(p => p[1]));
  return <><H1 right={<span className="flex items-center gap-2"><Sim/><button className="btn-s" onClick={() => confirm("Reset all demo data?") && act(() => api("/demo/reset", {method: "POST"}))}>Reset demo data</button></span>}>Analytics</H1>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Cases" value={stats.cases} hint={stats.dispatched + " dispatched"}/><Stat label="Hospital accept rate" value={stats.accept_rate == null ? "–" : pct(stats.accept_rate)} hint={stats.declines + " declines"}/>
      <Stat label="Avg ETT" value={stats.avg_ett ? stats.avg_ett + " min" : "–"} hint="approved cases"/><Stat label="Saved vs nearest" value={stats.avg_saved_vs_nearest == null ? "–" : stats.avg_saved_vs_nearest + " min"} hint={stats.not_nearest + " cases chose a farther hospital"}/></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2"><Card><h2 className="mb-3 font-display text-white">Dispatches by hospital</h2>{per.length === 0 && <p className="text-sm text-slate-400">Approve a dispatch to see data.</p>}
      {per.map(([n, v]) => <div key={n} className="mb-2 text-xs"><div className="flex justify-between"><span>{n}</span><span>{v}</span></div><div className="h-2 rounded bg-navy-900"><div className="h-2 rounded bg-teal-400" style={{width: v / mx * 100 + "%"}}/></div></div>)}</Card>
      <Card><h2 className="mb-3 font-display text-white">Current simulated ICU capacity</h2>{hospitals.map(h => <div key={h.id} className="mb-2 text-xs"><div className="flex justify-between"><span>{h.name}</span><span>{h.icu_free} free · load {pct(h.load)}</span></div>
        <div className="h-2 rounded bg-navy-900"><div className={"h-2 rounded " + (h.load > .8 ? "bg-red-400" : h.load > .6 ? "bg-amber-400" : "bg-teal-400")} style={{width: h.load * 100 + "%"}}/></div></div>)}</Card></div>
    <Card className="mt-4 overflow-x-auto"><h2 className="mb-2 font-display text-white">Case log</h2><table className="w-full min-w-[520px] text-left text-sm"><thead className="text-xs text-slate-400"><tr><th>Case</th><th>Type</th><th>Status</th><th>ETT</th><th>Vs nearest</th></tr></thead>
      <tbody>{cases.map(c => <tr key={c.id} className="border-t border-white/5"><td className="py-1.5 text-white">{c.id}</td><td>{c.kind}</td><td>{c.status}</td><td>{c.chosen_ett ?? "–"}</td><td>{c.saved_min != null ? (c.saved_min > 0 ? "−" + c.saved_min + " min" : "same") : "–"}</td></tr>)}</tbody></table></Card></>;
}
