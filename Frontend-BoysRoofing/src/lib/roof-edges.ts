/** Líneas de un reporte tipo Roofr: ridge, hip, valley, eave, rake. */

export const EDGE_KINDS = [
  { id: "ridge", label: "Ridge", es: "Cumbrera", color: "#86EFAC" },
  { id: "hip", label: "Hip", es: "Limatesa", color: "#C084FC" },
  { id: "valley", label: "Valley", es: "Limahoya", color: "#F87171" },
  { id: "eave", label: "Eave", es: "Alero", color: "#22C55E" },
  { id: "rake", label: "Rake", es: "Faldón", color: "#FACC15" },
] as const;

export type EdgeKind = (typeof EDGE_KINDS)[number]["id"];

export type RoofLine = {
  id: string;
  kind: EdgeKind;
  path: { lat: number; lng: number }[];
  source: "outline" | "interior" | "suggested";
};

export function edgeMeta(kind: EdgeKind) {
  return EDGE_KINDS.find((k) => k.id === kind)!;
}

export function cycleOutlineKind(kind: EdgeKind): EdgeKind {
  if (kind === "eave") return "rake";
  if (kind === "rake") return "hip";
  return "eave";
}

function toRad(d: number) {
  return (d * Math.PI) / 180;
}

export function segmentLengthFt(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const lat0 = toRad((a.lat + b.lat) / 2);
  const dx = (b.lng - a.lng) * 111412.84 * Math.cos(lat0);
  const dy = (b.lat - a.lat) * 110540;
  return Math.hypot(dx, dy) * 3.280839895;
}

export function pathLengthFt(path: { lat: number; lng: number }[]): number {
  let n = 0;
  for (let i = 0; i < path.length - 1; i++) n += segmentLengthFt(path[i], path[i + 1]);
  return n;
}

export function sumByKind(lines: RoofLine[]): Record<EdgeKind, number> {
  const totals: Record<EdgeKind, number> = { ridge: 0, hip: 0, valley: 0, eave: 0, rake: 0 };
  for (const line of lines) totals[line.kind] += pathLengthFt(line.path);
  return totals;
}

function pointInRing(lng: number, lat: number, ring: { lat: number; lng: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].lng;
    const yi = ring[i].lat;
    const xj = ring[j].lng;
    const yj = ring[j].lat;
    const hit = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function bearingDeg(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function angleDelta(a: number, b: number): number {
  const d = Math.abs(a - b) % 180;
  return d > 90 ? 180 - d : d;
}

function closedRing(coords: { lat: number; lng: number }[]): { lat: number; lng: number }[] {
  if (coords.length < 2) return coords;
  const a = coords[0];
  const b = coords[coords.length - 1];
  if (a.lat === b.lat && a.lng === b.lng) return coords.slice(0, -1);
  return coords;
}

/** Cumbrera sugerida: eje largo del techo, recortado al polígono. */
export function suggestRidge(coords: { lat: number; lng: number }[]): RoofLine | null {
  const ring = closedRing(coords);
  if (ring.length < 3) return null;
  const cx = ring.reduce((s, p) => s + p.lng, 0) / ring.length;
  const cy = ring.reduce((s, p) => s + p.lat, 0) / ring.length;
  const lat0 = toRad(cy);
  const mx = 111412.84 * Math.cos(lat0);
  const my = 110540;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of ring) {
    const x = (p.lng - cx) * mx;
    const y = (p.lat - cy) * my;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
  }
  const split = Math.sqrt((sxx - syy) ** 2 + 4 * sxy * sxy);
  const v1 = 2 * sxy;
  const v2 = syy - sxx + split;
  const len = Math.hypot(v1, v2) || 1;
  const dxM = v1 / len;
  const dyM = v2 / len;
  const stepLng = (dxM * 0.4) / mx;
  const stepLat = (dyM * 0.4) / my;
  const walk = (sign: number) => {
    let lng = cx;
    let lat = cy;
    let last = { lat: cy, lng: cx };
    for (let i = 0; i < 400; i++) {
      lng += sign * stepLng;
      lat += sign * stepLat;
      if (!pointInRing(lng, lat, ring)) return last;
      last = { lat, lng };
    }
    return last;
  };
  const a = walk(-1);
  const b = walk(1);
  if (segmentLengthFt(a, b) < 4) return null;
  return {
    id: "suggested-ridge",
    kind: "ridge",
    path: [a, b],
    source: "suggested",
  };
}

export function classifyOutline(coords: { lat: number; lng: number }[]): RoofLine[] {
  const ring = closedRing(coords);
  if (ring.length < 3) return [];
  const ridge = suggestRidge(ring);
  const ridgeBrg = ridge ? bearingDeg(ridge.path[0], ridge.path[1]) : 0;
  const lines: RoofLine[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (segmentLengthFt(a, b) < 1.5) continue;
    const brg = bearingDeg(a, b);
    const parallel = angleDelta(brg, ridgeBrg) < 35;
    lines.push({
      id: `outline-${i}`,
      kind: parallel ? "eave" : "rake",
      path: [a, b],
      source: "outline",
    });
  }
  return lines;
}
