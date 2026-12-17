import { Injectable } from '@nestjs/common';
import sharp from 'sharp';

const MAPBOX_SATELLITE_STYLE = 'mapbox/satellite-v9';
/**
 * Mapbox GL y la Static Images API miden el mundo a 512 px en el zoom 0.
 * Con 256 el contorno sale al doble de tamaño.
 */
const TILE_SIZE = 512;
const MIN_ROOF_M2 = 20;
const MAX_ROOF_M2 = 20000;
const NEAREST_M = 12;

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
      if (edge.bx === edges[start].ax && edge.by === edges[start].ay) break;
      const options = from.get(`${edge.bx},${edge.by}`);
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

function pickBestRing(lng: number, lat: number, rings: [number, number][][]): [number, number][] | null {
  let containing: [number, number][] | null = null;
  let containingArea = Infinity;
  let nearest: [number, number][] | null = null;
  let nearestDist = Infinity;
  for (const geom of rings) {
    if (!geom || geom.length < 3) continue;
    const ring = closeRing(geom);
    const area = ringAreaM2(ring);
    if (area < MIN_ROOF_M2 || area > MAX_ROOF_M2) continue;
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
  return nearestDist <= NEAREST_M ? nearest : null;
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
    const ms = await this.fromMicrosoftFootprint(lng, lat);
    if (ms) return { polygon: ms, source: 'building' };

    const building = await this.fromBuildingFootprint(lng, lat);
    if (building) return { polygon: building, source: 'building' };

    try {
      const satellite = await this.fromSatelliteColor(lng, lat, zoom, width, height, mapboxToken);
      if (satellite) return { polygon: satellite, source: 'satellite' };
    } catch {
      // Imagen satelital opcional; no tumbar la detección
    }
    return null;
  }

  /** Microsoft Building Footprints (EE. UU.): suele cubrir casas que OSM no tiene. */
  private async fromMicrosoftFootprint(lng: number, lat: number): Promise<[number, number][] | null> {
    const padLat = 45 / 110540;
    const padLng = 45 / (111412.84 * Math.cos((lat * Math.PI) / 180));
    const xmin = lng - padLng;
    const ymin = lat - padLat;
    const xmax = lng + padLng;
    const ymax = lat + padLat;
    const url =
      'https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/MSBFP2/FeatureServer/0/query' +
      `?geometry=${xmin},${ymin},${xmax},${ymax}&geometryType=esriGeometryEnvelope&inSR=4326` +
      '&spatialRel=esriSpatialRelIntersects&outFields=&returnGeometry=true&outSR=4326&f=geojson';
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'BoysRoofing-measure/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        features?: { geometry?: { type?: string; coordinates?: [number, number][][] | [number, number][][][] } }[];
      };
      const rings: [number, number][][] = [];
      for (const f of data.features ?? []) {
        const parts =
          f.geometry?.type === 'Polygon'
            ? (f.geometry.coordinates as [number, number][][])
            : f.geometry?.type === 'MultiPolygon'
              ? (f.geometry.coordinates as [number, number][][][]).map((p) => p[0])
              : [];
        for (const geom of parts) {
          if (geom && geom.length >= 3) rings.push(geom.map((p) => [p[0], p[1]] as [number, number]));
        }
      }
      return pickBestRing(lng, lat, rings);
    } catch {
      return null;
    }
  }

  /** Huella del edificio en OpenStreetMap. */
  private async fromBuildingFootprint(lng: number, lat: number): Promise<[number, number][] | null> {
    const query = `[out:json][timeout:8];way["building"](around:80,${lat},${lng});out geom;`;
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
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) continue;
        const text = await res.text();
        if (!text.trim().startsWith('{')) continue;
        const data = JSON.parse(text) as {
          elements?: { geometry?: { lon: number; lat: number }[] }[];
        };
        const rings = (data.elements ?? [])
          .map((el) => el.geometry)
          .filter((geom): geom is { lon: number; lat: number }[] => !!geom && geom.length >= 3)
          .map((geom) => geom.map((p) => [p.lon, p.lat] as [number, number]));
        const picked = pickBestRing(lng, lat, rings);
        if (picked) return picked;
      } catch {
        continue;
      }
    }
    return null;
  }

  /**
   * Si no hay huella, sigue el color del techo bajo el pin.
   * Mapbox si hay token; si no, imagen de ESRI (no hace falta clave).
   */
  private async fromSatelliteColor(
    lng: number,
    lat: number,
    zoom: number,
    width: number,
    height: number,
    mapboxToken: string,
  ): Promise<[number, number][] | null> {
    if (mapboxToken) {
      const mapbox = await this.fromMapboxStatic(lng, lat, zoom, width, height, mapboxToken);
      if (mapbox) return mapbox;
    }
    return this.fromEsriImagery(lng, lat);
  }

  private async fromMapboxStatic(
    lng: number,
    lat: number,
    zoom: number,
    width: number,
    height: number,
    mapboxToken: string,
  ): Promise<[number, number][] | null> {
    const url = `https://api.mapbox.com/styles/v1/${MAPBOX_SATELLITE_STYLE}/static/${lng},${lat},${zoom}/${width}x${height}?access_token=${encodeURIComponent(mapboxToken)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width;
    const h = info.height;
    const mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (TILE_SIZE * Math.pow(2, zoom));
    return this.floodToPolygon(data, info.channels, w, h, (px, py) => pixelToLngLat(px, py, lng, lat, zoom, w, h), mpp);
  }

  private async fromEsriImagery(lng: number, lat: number): Promise<[number, number][] | null> {
    const halfM = 90;
    const halfLat = halfM / 110540;
    const halfLng = halfM / (111412.84 * Math.cos((lat * Math.PI) / 180));
    const xmin = lng - halfLng;
    const ymin = lat - halfLat;
    const xmax = lng + halfLng;
    const ymax = lat + halfLat;
    const w = 640;
    const h = 640;
    const url =
      'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export' +
      `?bbox=${xmin},${ymin},${xmax},${ymax}&bboxSR=4326&imageSR=4326&size=${w},${h}&format=jpg&f=image`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'BoysRoofing-measure/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const iw = info.width;
    const ih = info.height;
    const mpp = (2 * halfM) / ih;
    return this.floodToPolygon(data, info.channels, iw, ih, (px, py) => {
      const plng = xmin + (px / iw) * (xmax - xmin);
      const plat = ymax - (py / ih) * (ymax - ymin);
      return [plng, plat];
    }, mpp);
  }

  private floodToPolygon(
    rgb: Buffer,
    channels: number,
    w: number,
    h: number,
    toLngLat: (px: number, py: number) => [number, number],
    mpp: number,
  ): [number, number][] | null {
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    const seeds: [number, number][] = [
      [cx, cy],
      [cx - 8, cy],
      [cx + 8, cy],
      [cx, cy - 8],
      [cx, cy + 8],
    ];
    const minPx = 20 / (mpp * mpp);
    const maxPx = 1800 / (mpp * mpp);

    let chosen: Uint8Array | null = null;
    for (const [sx, sy] of seeds) {
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const seed = this.seedColor(rgb, channels, w, h, sx, sy);
      if (this.isVegetation(seed[0], seed[1], seed[2])) continue;
      for (const maxDist of [16, 24, 34, 48, 64, 88]) {
        const mask = this.floodSimilar(rgb, channels, w, h, sx, sy, seed, maxDist);
        this.fillHoles(mask, w, h);
        let count = 0;
        for (let i = 0; i < mask.length; i++) count += mask[i];
        if (count > maxPx || this.leaked(mask, w, h)) continue;
        if (count >= minPx) {
          chosen = mask;
          break;
        }
      }
      if (chosen) break;
    }
    if (!chosen) return null;

    const boundary = outlineRing(chosen, w, h);
    if (boundary.length < 4) return null;
    const step = Math.max(1, Math.floor(boundary.length / 180));
    const sampled = boundary.filter((_, i) => i % step === 0);
    const simplified = douglasPeucker(sampled, 2.2);
    if (simplified.length < 3) return null;
    return closeRing(simplified.map(([px, py]) => toLngLat(px, py)));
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
    const pad = Math.max(8, Math.floor(Math.min(w, h) * 0.03));
    const seedIsVeg = this.isVegetation(seed[0], seed[1], seed[2]);
    while (stack.length) {
      const [x, y] = stack.pop()!;
      if (x < pad || y < pad || x >= w - pad || y >= h - pad) continue;
      const i = y * w + x;
      if (mask[i]) continue;
      const o = i * channels;
      const r = rgb[o] ?? 0;
      const g = rgb[o + 1] ?? 0;
      const b = rgb[o + 2] ?? 0;
      if (!seedIsVeg && this.isVegetation(r, g, b)) continue;
      const dr = r - seed[0];
      const dg = g - seed[1];
      const db = b - seed[2];
      if (dr * dr + dg * dg + db * db > maxDist2) continue;
      mask[i] = 1;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return mask;
  }

  private fillHoles(mask: Uint8Array, w: number, h: number) {
    for (let iter = 0; iter < 2; iter++) {
      const next = Uint8Array.from(mask);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (mask[i]) continue;
          let n = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              n += mask[(y + dy) * w + (x + dx)];
            }
          }
          if (n >= 5) next[i] = 1;
        }
      }
      mask.set(next);
    }
  }

  private leaked(mask: Uint8Array, w: number, h: number): boolean {
    const pad = Math.max(8, Math.floor(Math.min(w, h) * 0.03));
    let n = 0;
    for (let x = pad; x < w - pad; x++) {
      n += mask[pad * w + x] + mask[(h - pad - 1) * w + x];
    }
    for (let y = pad; y < h - pad; y++) {
      n += mask[y * w + pad] + mask[y * w + (w - pad - 1)];
    }
    return n > 24;
  }

  private isVegetation(r: number, g: number, b: number): boolean {
    return g > r + 12 && g > b + 8 && g > 50;
  }

  private seedColor(
    rgb: Buffer,
    channels: number,
    w: number,
    h: number,
    cx: number,
    cy: number,
  ): [number, number, number] {
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    let rAll = 0;
    let gAll = 0;
    let bAll = 0;
    let nAll = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const o = (y * w + x) * channels;
        const pr = rgb[o] ?? 0;
        const pg = rgb[o + 1] ?? 0;
        const pb = rgb[o + 2] ?? 0;
        rAll += pr;
        gAll += pg;
        bAll += pb;
        nAll += 1;
        if (this.isVegetation(pr, pg, pb)) continue;
        r += pr;
        g += pg;
        b += pb;
        n += 1;
      }
    }
    if (n) return [r / n, g / n, b / n];
    return nAll ? [rAll / nAll, gAll / nAll, bAll / nAll] : [0, 0, 0];
  }
}
