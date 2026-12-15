import {useEffect, useRef} from "react"; import L from "leaflet"; import "leaflet/dist/leaflet.css";
export default function MapView({data, selId, onPick, height = 420}) {
  const el = useRef(), map = useRef(), layer = useRef();
  useEffect(() => {
    map.current = L.map(el.current).setView([19.07, 72.87], 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {attribution: "© OpenStreetMap contributors"}).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current); return () => map.current.remove();
  }, []);
  useEffect(() => {
    const g = layer.current; g.clearLayers(); if (!data) return;
    data.zones.forEach(z => L.circle([z.lat, z.lng], {radius: z.radius, color: "#f87171", weight: 1, fillOpacity: .2}).bindTooltip("Monsoon risk (simulated): " + z.name).addTo(g));
    const c = data.case, pts = [[c.lat, c.lng]];
    L.marker([c.lat, c.lng], {icon: L.divIcon({className: "", html: '<div style="background:#f43f5e;border:2px solid #fff;width:18px;height:18px;border-radius:50%"></div>', iconSize: [18, 18]})}).bindTooltip("Incident " + c.id).addTo(g);
    data.ranked.forEach(h => {
      const sel = h.id === selId, col = h.rank === 1 ? "#2dd4bf" : "#94a3b8";
      L.marker([h.lat, h.lng], {icon: L.divIcon({className: "", iconSize: [26, 26], html: `<div style="background:${col};color:#06101e;font:700 13px sans-serif;width:26px;height:26px;border-radius:6px;display:flex;align-items:center;justify-content:center;outline:${sel ? "3px solid #fff" : "0"}">${h.rank}</div>`})})
        .bindTooltip(`${h.name} · ETT ${h.ett} min`).on("click", () => onPick && onPick(h.id)).addTo(g);
      if (sel) {
        h.alts.forEach(a => L.polyline(a.coords, {color: "#94a3b8", weight: 4, dashArray: "6 8"}).bindTooltip(`Alternative ${a.eta} min`).addTo(g));
        L.polyline(h.route.coords, {color: "#2dd4bf", weight: 5}).bindTooltip(`Recommended route ${h.route.eta} min`).addTo(g); pts.push(...h.route.coords);
      } else pts.push([h.lat, h.lng]);
    });
    data.ineligible.forEach(h => L.circleMarker([h.lat, h.lng], {radius: 6, color: "#64748b", fillOpacity: .6}).bindTooltip(`${h.name} – ineligible: ${h.reason}`).addTo(g));
    map.current.fitBounds(pts, {padding: [30, 30], maxZoom: 14});
  }, [data, selId]);
  return <div ref={el} style={{height}} className="w-full border border-white/10 rounded-xl"/>;
}
