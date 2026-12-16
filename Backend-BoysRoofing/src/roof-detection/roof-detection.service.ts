import { Injectable } from '@nestjs/common';
import sharp from 'sharp';

const MAPBOX_SATELLITE_STYLE = 'mapbox/satellite-v9';
/**
 * Mapbox GL y la Static Images API miden el mundo a 512 px en el zoom 0.
 * Con 256 el contorno sale al doble de tamaño.
 */
const TILE_SIZE = 512;

function scaleLng(zoom: number, latDeg: number): number {
  return 360 / (TILE_SIZE * Math.pow(2, zoom)) / Math.cos((latDeg * Math.PI) / 180);
}
function scaleLat(zoom: number): number {
  return 360 / (TILE_SIZE * Math.pow(2, zoom));
}

function pixelToLngLat(
  px: number,
  py: number,
  centerLng: number,
  centerLat: number,
  zoom: number,
  w: number,
  h: number,
): [number, number] {
  const lng = centerLng + (px - w / 2) * scaleLng(zoom, centerLat);
  const lat = centerLat - (py - h / 2) * scaleLat(zoom);
  return [lng, lat];
}

function pointInRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function ringAreaM2(ring: [number, number][]): number {
  if (ring.length < 3) return 0;
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const mLng = 111412.84 * Math.cos((lat0 * Math.PI) / 180);
  const mLat = 110540;
  let area2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area2 += a[0] * mLng * (b[1] * mLat) - b[0] * mLng * (a[1] * mLat);
  }
  return Math.abs(area2) / 2;
}

function closeRing(ring: [number, number][]): [number, number][] {
  if (ring.length < 3) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) return ring;
  return [...ring, [first[0], first[1]]];
}

function douglasPeucker(points: [number, number][], epsilon: number): [number, number][] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let maxIdx = 0;
  const end = points.length - 1;
  const [sx, sy] = points[0];
  const [ex, ey] = points[end];
  const denom = Math.sqrt((ey - sy) ** 2 + (ex - sx) ** 2) || 1;
  for (let i = 1; i < end; i++) {
    const [px, py] = points[i];
    const dist = Math.abs((ey - sy) * px - (ex - sx) * py + ex * sy - ey * sx) / denom;
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }
  if (maxDist < epsilon) return [points[0], points[end]];
  const left = douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
  const right = douglasPeucker(points.slice(maxIdx), epsilon);
  return [...left.slice(0, -1), ...right];
}

function ringPixelArea(ring: [number, number][]): number {
  let area2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area2) / 2;
}

/**
 * Borde exacto de la máscara, encadenando los lados de cada píxel.
 * Conserva entrantes y formas en L.
 */
function outlineRing(mask: Uint8Array, w: number, h: number): [number, number][] {
  type Edge = { ax: number; ay: number; bx: number; by: number; used: boolean };
  const edges: Edge[] = [];
  const from = new Map<string, number[]>();
  const add = (ax: number, ay: number, bx: number, by: number) => {
    const i = edges.length;
    edges.push({ ax, ay, bx, by, used: false });
    const key = `${ax},${ay}`;
    const list = from.get(key);
    if (list) list.push(i);
    else from.set(key, [i]);
  };
  const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (!filled(x, y - 1)) add(x + 1, y, x, y);
      if (!filled(x + 1, y)) add(x + 1, y + 1, x + 1, y);
      if (!filled(x, y + 1)) add(x, y + 1, x + 1, y + 1);
      if (!filled(x - 1, y)) add(x, y, x, y + 1);
    }
  }
  if (!edges.length) return [];

  let best: [number, number][] = [];
  let bestArea = 0;
  for (let start = 0; start < edges.length; start++) {
    if (edges[start].used) continue;
    const ring: [number, number][] = [];
    let current = start;
    for (let guard = 0; guard < edges.length + 2; guard++) {
      const edge = edges[current];
      if (edge.used) break;
      edge.used = true;
      ring.push([edge.ax, edge.ay]);
      const nextKey = `${edge.bx},${edge.by}`;
      if (edge.bx === edges[start].ax && edge.by === edges[start].ay) break;
      const options = from.get(nextKey);
      const next = options?.find((i) => !edges[i].used);
      if (next == null) break;
      current = next;
    }
    const area = ringPixelArea(ring);
    if (area > bestArea && ring.length >= 4) {
      bestArea = area;
      best = ring;
    }
  }
  return best;
}

type Detection = { polygon: [number, number][]; source: 'building' | 'satellite' };

@Injectable()
export class RoofDetectionService {
  async detectRoof(
    lng: number,
    lat: number,
    zoom: number,
    width: number,
    height: number,
    mapboxToken: string,
  ): Promise<Detection | null> {
    const building = await this.fromBuildingFootprint(lng, lat);
    if (building) return { polygon: building, source: 'building' };

    const satellite = await this.fromSatelliteColor(lng, lat, zoom, width, height, mapboxToken);
    if (satellite) return { polygon: satellite, source: 'satellite' };
    return null;
  }

  /** Huella del edificio en OpenStreetMap: el contorno medido de la casa, no una mancha. */
  private async fromBuildingFootprint(lng: number, lat: number): Promise<[number, number][] | null> {
    const query = `[out:json][timeout:8];way["building"](around:35,${lat},${lng});out geom;`;
    const endpoints = [
      'https://overpass.openstreetmap.fr/api/interpreter',
      'https://overpass-api.de/api/interpreter',
    ];
    for (const endpoint of endpoints) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'text/plain',
            'User-Agent': 'BoysRoofing-measure/1.0',
          },
          body: query,
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) continue;
        const text = await res.text();
        if (!text.trim().startsWith('{')) continue;
        const data = JSON.parse(text) as {
          elements?: { geometry?: { lon: number; lat: number }[] }[];
        };
        const picked = this.pickBuilding(lng, lat, data.elements ?? []);
        if (picked) return picked;
      } catch {
        continue;
      }
    }
    return null;
  }

  private pickBuilding(
    lng: number,
    lat: number,
    elements: { geometry?: { lon: number; lat: number }[] }[],
  ): [number, number][] | null {
    let containing: [number, number][] | null = null;
    let containingArea = Infinity;
    let nearest: [number, number][] | null = null;
    let nearestDist = Infinity;
    for (const el of elements) {
      const geom = el.geometry;
      if (!geom || geom.length < 3) continue;
      const ring = closeRing(geom.map((p) => [p.lon, p.lat] as [number, number]));
      const area = ringAreaM2(ring);
      if (area < 25 || area > 2500) continue;
      if (pointInRing(lng, lat, ring) && area < containingArea) {
        containingArea = area;
        containing = ring;
        continue;
      }
      const cLng = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const cLat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      const mLng = 111412.84 * Math.cos((lat * Math.PI) / 180);
      const dist = Math.hypot((cLng - lng) * mLng, (cLat - lat) * 110540);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = ring;
      }
    }
    if (containing) return containing;
    return nearestDist <= 12 ? nearest : null;
  }

  /**
   * Si no hay huella, sigue el color del techo bajo el pin.
   * Sirve en techos claros, rojos o grises. El usuario corrige las esquinas.
   */
  private async fromSatelliteColor(
    lng: number,
    lat: number,
    zoom: number,
    width: number,
    height: number,
    mapboxToken: string,
  ): Promise<[number, number][] | null> {
    const url = `https://api.mapbox.com/styles/v1/${MAPBOX_SATELLITE_STYLE}/static/${lng},${lat},${zoom}/${width}x${height}?access_token=${encodeURIComponent(mapboxToken)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch satellite image');
    const buf = Buffer.from(await res.arrayBuffer());
    const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width;
    const h = info.height;
    const channels = info.channels;
    const rgb = data;
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    const seed = cx * channels + 0;
    const seedColor: [number, number, number] = [rgb[seed] ?? 0, rgb[seed + 1] ?? 0, rgb[seed + 2] ?? 0];

    const mpp =
      (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (TILE_SIZE * Math.pow(2, zoom));
    const minPx = 35 / (mpp * mpp);
    const maxPx = 900 / (mpp * mpp);

    let chosen: Uint8Array | null = null;
    for (const maxDist of [18, 28, 40, 55]) {
      const mask = this.floodSimilar(rgb, channels, w, h, cx, cy, seedColor, maxDist);
      let count = 0;
      for (let i = 0; i < mask.length; i++) count += mask[i];
      if (count >= minPx && count <= maxPx) {
        chosen = mask;
        break;
      }
      if (count > maxPx) break;
      chosen = count >= minPx ? mask : chosen;
    }
    if (!chosen) return null;

    const boundary = outlineRing(chosen, w, h);
    if (boundary.length < 4) return null;
    const step = Math.max(1, Math.floor(boundary.length / 180));
    const sampled = boundary.filter((_, i) => i % step === 0);
    const simplified = douglasPeucker(sampled, 2.2);
    if (simplified.length < 3) return null;

    return closeRing(simplified.map(([px, py]) => pixelToLngLat(px, py, lng, lat, zoom, w, h)));
  }

  private floodSimilar(
    rgb: Buffer,
    channels: number,
    w: number,
    h: number,
    cx: number,
    cy: number,
    seed: [number, number, number],
    maxDist: number,
  ): Uint8Array {
    const mask = new Uint8Array(w * h);
    const stack: [number, number][] = [[cx, cy]];
    const maxDist2 = maxDist * maxDist;
    const pad = Math.floor(Math.min(w, h) * 0.08);
    while (stack.length) {
      const [x, y] = stack.pop()!;
      if (x < pad || y < pad || x >= w - pad || y >= h - pad) continue;
      const i = y * w + x;
      if (mask[i]) continue;
      const o = i * channels;
      const dr = (rgb[o] ?? 0) - seed[0];
      const dg = (rgb[o + 1] ?? 0) - seed[1];
      const db = (rgb[o + 2] ?? 0) - seed[2];
      if (dr * dr + dg * dg + db * db > maxDist2) continue;
      mask[i] = 1;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return mask;
  }
}
