const B = import.meta.env.VITE_API_URL || "/api";
export async function api(path, opts = {}) {
  const r = await fetch(B + path, {method: opts.method || "GET", headers: {"Content-Type": "application/json"}, body: opts.body ? JSON.stringify(opts.body) : undefined});
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(typeof e.detail === "string" ? e.detail : e.detail ? e.detail.map(d => d.loc.slice(-1) + ": " + d.msg).join("; ") : "Request failed"); }
  return r.json();
}
