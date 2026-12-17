"use client";

import { setOptions, importLibrary } from "@googlemaps/js-api-loader";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapPinIcon,
  TrashIcon,
  DocumentArrowDownIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  CubeIcon,
  ClipboardDocumentIcon,
  DocumentTextIcon,
  SparklesIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import {
  PITCH_OPTIONS,
  WASTE_OPTIONS,
  computeRoofingSummary,
  type RoofingSummary,
} from "@/lib/roofing";
import {
  EDGE_KINDS,
  classifyOutline,
  cycleOutlineKind,
  edgeMeta,
  suggestRidge,
  sumByKind,
  type EdgeKind,
  type RoofLine,
} from "@/lib/roof-edges";
import { API_BASE_URL } from "@/lib/api";

type Measure = {
  areaM2: number;
  areaFt2: number;
  perimeterM: number;
  perimeterFt: number;
};

function toFeet(m: number) {
  return m * 3.280839895;
}
function m2ToFt2(m2: number) {
  return m2 * 10.7639104167;
}
function fmt(n: number, d = 1) {
  if (!Number.isFinite(n)) return "0";
  return n.toFixed(d);
}

const POLYGON_STYLE: google.maps.PolygonOptions = {
  fillColor: "#BA181B",
  fillOpacity: 0.18,
  strokeWeight: 1,
  strokeColor: "#E5383B",
  strokeOpacity: 0.35,
  editable: true,
  draggable: false,
  clickable: false,
};

export default function RoofMeasureMap() {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const polygonRef = useRef<google.maps.Polygon | null>(null);
  const pinOverlayRef = useRef<{ remove: () => void } | null>(null);
  const placingPinRef = useRef(false);
  const detectingRef = useRef(false);
  const detectAtRef = useRef<(lng: number, lat: number) => Promise<void>>(async () => {});
  const dropPinRef = useRef<(lng: number, lat: number) => void>(() => {});
  const drawingRef = useRef(false);
  const sketchPointsRef = useRef<google.maps.LatLng[]>([]);
  const sketchLineRef = useRef<google.maps.Polyline | null>(null);
  const [drawing, setDrawing] = useState(false);

  const apiKey = useMemo(() => (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim(), []);
  const mapboxToken = useMemo(() => (process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "").trim(), []);

  const [mapReady, setMapReady] = useState(false);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [query, setQuery] = useState("");
  const [selectedPlace, setSelectedPlace] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [detectingRoof, setDetectingRoof] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pitchKey, setPitchKey] = useState("0");
  const [wastePercent, setWastePercent] = useState(10);
  const [ridgeLengthOverride, setRidgeLengthOverride] = useState("");
  const [detectionPin, setDetectionPin] = useState<{ lng: number; lat: number } | null>(null);
  const [placingPin, setPlacingPin] = useState(false);
  const [roofLines, setRoofLines] = useState<RoofLine[]>([]);
  const lineKindRef = useRef<EdgeKind | null>(null);
  const lineOverlaysRef = useRef<google.maps.Polyline[]>([]);
  const [lineTool, setLineTool] = useState<EdgeKind | null>(null);

  const ridgeOverrideNum = useMemo(() => {
    const n = parseFloat(ridgeLengthOverride.replace(/,/g, "."));
    return Number.isFinite(n) && n >= 0 ? n : null;
  }, [ridgeLengthOverride]);

  const roofingSummary = useMemo((): RoofingSummary | null => {
    if (!measure) return null;
    const totals = sumByKind(roofLines);
    return computeRoofingSummary(
      measure.areaFt2,
      measure.perimeterFt,
      pitchKey,
      wastePercent,
      ridgeOverrideNum,
      {
        ridgeFt: totals.ridge,
        hipFt: totals.hip,
        valleyFt: totals.valley,
        eaveFt: totals.eave,
        rakeFt: totals.rake,
      },
    );
  }, [measure, pitchKey, wastePercent, ridgeOverrideNum, roofLines]);

  function polygonCoords(poly: google.maps.Polygon): [number, number][] {
    return poly
      .getPath()
      .getArray()
      .map((ll) => [ll.lng(), ll.lat()] as [number, number]);
  }

  function updateMeasureFromPolygon(poly: google.maps.Polygon) {
    const path = poly.getPath();
    if (path.getLength() < 3) {
      setMeasure(null);
      return;
    }
    const areaM2 = google.maps.geometry.spherical.computeArea(path);
    const perimeterM = google.maps.geometry.spherical.computeLength(path);
    setMeasure({
      areaM2,
      areaFt2: m2ToFt2(areaM2),
      perimeterM,
      perimeterFt: toFeet(perimeterM),
    });
  }

  function bindPolygon(poly: google.maps.Polygon) {
    if (polygonRef.current && polygonRef.current !== poly) {
      polygonRef.current.setMap(null);
    }
    polygonRef.current = poly;
    const path = poly.getPath();
    path.addListener("set_at", () => {
      updateMeasureFromPolygon(poly);
      rebuildOutlineFromPoly(poly);
    });
    path.addListener("insert_at", () => {
      updateMeasureFromPolygon(poly);
      rebuildOutlineFromPoly(poly);
    });
    path.addListener("remove_at", () => {
      updateMeasureFromPolygon(poly);
      rebuildOutlineFromPoly(poly);
    });
    updateMeasureFromPolygon(poly);
    rebuildOutlineFromPoly(poly);
  }

  function rebuildOutlineFromPoly(poly: google.maps.Polygon) {
    const coords = poly
      .getPath()
      .getArray()
      .map((ll) => ({ lat: ll.lat(), lng: ll.lng() }));
    const outline = classifyOutline(coords);
    const ridge = suggestRidge(coords);
    setRoofLines((prev) => {
      const interior = prev.filter((l) => l.source === "interior");
      return [...outline, ...(ridge ? [ridge] : []), ...interior];
    });
  }

  function setPolygonFromRing(ring: [number, number][]) {
    const map = mapRef.current;
    if (!map || ring.length < 3) return;
    let coords = ring.map(([lng, lat]) => ({ lng, lat }));
    const first = coords[0];
    const last = coords[coords.length - 1];
    if (first.lng === last.lng && first.lat === last.lat) coords = coords.slice(0, -1);
    if (polygonRef.current) {
      polygonRef.current.setMap(null);
      polygonRef.current = null;
    }
    const poly = new google.maps.Polygon({
      ...POLYGON_STYLE,
      paths: coords,
      map,
    });
    bindPolygon(poly);
    stopDrawing();
    const bounds = new google.maps.LatLngBounds();
    coords.forEach((c) => bounds.extend(c));
    map.fitBounds(bounds, 64);
  }

  function clearSketch() {
    sketchLineRef.current?.setMap(null);
    sketchLineRef.current = null;
    sketchPointsRef.current = [];
  }

  function stopDrawing() {
    drawingRef.current = false;
    setDrawing(false);
    lineKindRef.current = null;
    setLineTool(null);
    mapRef.current?.setOptions({ disableDoubleClickZoom: false, draggableCursor: undefined });
  }

  function startDrawing() {
    const map = mapRef.current;
    if (!map) return;
    clearPolygon();
    clearSketch();
    drawingRef.current = true;
    setDrawing(true);
    map.setOptions({ disableDoubleClickZoom: true, draggableCursor: "crosshair" });
  }

  function finishSketch() {
    const pts = sketchPointsRef.current;
    const lineKind = lineKindRef.current;
    if (lineKind) {
      if (pts.length < 2) {
        setErrorMsg("Marca al menos dos puntos para esa línea.");
        return;
      }
      const path = pts.map((p) => ({ lat: p.lat(), lng: p.lng() }));
      clearSketch();
      stopDrawing();
      lineKindRef.current = null;
      setLineTool(null);
      setRoofLines((prev) => [
        ...prev,
        { id: `${lineKind}-${Date.now()}`, kind: lineKind, path, source: "interior" },
      ]);
      return;
    }
    if (pts.length < 3) {
      setErrorMsg("Marca al menos tres esquinas del techo.");
      return;
    }
    const ring = pts.map((p) => [p.lng(), p.lat()] as [number, number]);
    clearSketch();
    stopDrawing();
    setPolygonFromRing(ring);
  }

  function startLineTool(kind: EdgeKind) {
    const map = mapRef.current;
    if (!map) return;
    clearSketch();
    lineKindRef.current = kind;
    drawingRef.current = true;
    setLineTool(kind);
    setDrawing(true);
    map.setOptions({ disableDoubleClickZoom: true, draggableCursor: "crosshair" });
  }

  function clearPolygon() {
    clearSketch();
    stopDrawing();
    if (polygonRef.current) {
      polygonRef.current.setMap(null);
      polygonRef.current = null;
    }
    setMeasure(null);
    setRoofLines([]);
    lineKindRef.current = null;
    setLineTool(null);
  }

  async function geocodeAddress(address: string) {
    if (!mapboxToken) return null;
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
      address,
    )}.json?country=us&limit=1&access_token=${mapboxToken}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const feature = data.features?.[0];
    if (!feature?.center) return null;
    return feature as { place_name: string; center: [number, number] };
  }

  async function reverseGeocode(lng: number, lat: number) {
    if (!mapboxToken) return null;
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?types=address&limit=1&access_token=${mapboxToken}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return (data.features?.[0] as { place_name: string; center: [number, number] } | undefined) ?? null;
  }

  function goToMyLocation() {
    const map = mapRef.current;
    if (!map) return;
    if (!navigator.geolocation) {
      setErrorMsg("Tu navegador no soporta geolocalización.");
      return;
    }
    setErrorMsg("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latLng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        map.setCenter(latLng);
        map.setZoom(20);
        try {
          const rev = await reverseGeocode(latLng.lng, latLng.lat);
          if (rev) {
            setSelectedPlace(rev.place_name);
            setQuery(rev.place_name);
            sessionStorage.setItem(
              "br_last_place",
              JSON.stringify({ place_name: rev.place_name, center: rev.center }),
            );
          }
        } catch {
          // la ubicación ya está en el mapa
        }
      },
      () => setErrorMsg("No se pudo obtener tu ubicación (permiso o error)."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function searchExact() {
    if (!query.trim()) return;
    const map = mapRef.current;
    if (!map) return;
    setSearching(true);
    setErrorMsg("");
    try {
      const result = await geocodeAddress(query.trim());
      if (!result) {
        setErrorMsg("No encontré esa dirección. Intenta con más detalle.");
        return;
      }
      setSelectedPlace(result.place_name);
      setQuery(result.place_name);
      map.setCenter({ lng: result.center[0], lat: result.center[1] });
      map.setZoom(20);
      try {
        sessionStorage.setItem("br_last_place", JSON.stringify(result));
      } catch {}
    } catch {
      setErrorMsg("Error al buscar la dirección.");
    } finally {
      setSearching(false);
    }
  }

  function placeDetectionPin() {
    const map = mapRef.current;
    if (!map) return;
    stopDrawing();
    placingPinRef.current = true;
    setPlacingPin(true);
    map.setOptions({ draggableCursor: "crosshair" });
    setErrorMsg("");
    setSuccessMsg("Haz clic en el centro del techo. Se detecta solo al soltar el pin.");
  }

  function dropPin(lng: number, lat: number) {
    setDetectionPin({ lng, lat });
    placingPinRef.current = false;
    setPlacingPin(false);
    mapRef.current?.setOptions({ draggableCursor: undefined });
    void detectAtRef.current(lng, lat);
  }

  function removeDetectionPin() {
    placingPinRef.current = false;
    setPlacingPin(false);
    setDetectionPin(null);
    mapRef.current?.setOptions({ draggableCursor: undefined });
  }

  function copySummaryToClipboard() {
    if (!roofingSummary || !measure) return;
    const pitchLabel = PITCH_OPTIONS.find((p) => p.value === pitchKey)?.label ?? pitchKey + "/12";
    const text = [
      "BOYS ROOFING — Medición de techo",
      "────────────────────────────",
      `Dirección: ${selectedPlace || query.trim()}`,
      `Fecha: ${new Date().toLocaleString()}`,
      "",
      "Áreas:",
      `  Planta (satélite): ${fmt(measure.areaFt2, 0)} ft²`,
      `  Pitch: ${pitchLabel}`,
      `  Techo real: ${fmt(roofingSummary.actualRoofAreaFt2, 0)} ft²`,
      `  Squares: ${fmt(roofingSummary.squares, 2)} (a ordenar: ${fmt(
        roofingSummary.squaresWithWaste,
        2,
      )} con ${wastePercent}% desperdicio)`,
      `  Perímetro: ${fmt(measure.perimeterFt, 0)} ft`,
      "",
      "Materiales sugeridos:",
      `  Bundles (tejas): ${roofingSummary.materials.bundlesShingles}`,
      `  Rollos underlayment: ${roofingSummary.materials.underlaymentRolls}`,
      `  Clavos: ${roofingSummary.materials.nailsLbs} lbs`,
      `  Ridge cap: ${roofingSummary.materials.ridgeCapLinearFt} ft${
        ridgeOverrideNum != null ? " (medido)" : ""
      }`,
      `  Drip edge: ${roofingSummary.materials.dripEdgeLinearFt} ft`,
      `  Valley: ${roofingSummary.materials.valleyLinearFt} ft`,
      "",
      "Líneas:",
      `  Ridge: ${fmt(roofingSummary.edges?.ridgeFt ?? 0, 0)} ft`,
      `  Hip: ${fmt(roofingSummary.edges?.hipFt ?? 0, 0)} ft`,
      `  Valley: ${fmt(roofingSummary.edges?.valleyFt ?? 0, 0)} ft`,
      `  Eave: ${fmt(roofingSummary.edges?.eaveFt ?? 0, 0)} ft`,
      `  Rake: ${fmt(roofingSummary.edges?.rakeFt ?? 0, 0)} ft`,
      "",
      "* Estimación por satélite. Verificar en sitio.",
    ].join("\n");
    navigator.clipboard.writeText(text).then(
      () => {
        setSuccessMsg("Resumen copiado al portapapeles.");
        setTimeout(() => setSuccessMsg(""), 3000);
      },
      () => setErrorMsg("No se pudo copiar."),
    );
  }

  async function detectRoofAt(lng: number, lat: number) {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      setErrorMsg("El pin no tiene una posición válida. Vuelve a colocarlo en el techo.");
      return;
    }
    if (detectingRef.current) return;
    detectingRef.current = true;
    const zoom = Math.min(21, Math.max(19, Math.round(map.getZoom() ?? 20)));
    setDetectingRoof(true);
    setErrorMsg("");
    setSuccessMsg("Detectando el techo bajo el pin…");
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("br_admin_token") : null;
      const res = await fetch(`${API_BASE_URL}/roof-detection/detect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ lng, lat, zoom, width: 640, height: 640 }),
      });
      const raw = await res.text();
      let data: { polygon?: [number, number][]; message?: string | string[]; source?: string } = {};
      try {
        data = raw ? (JSON.parse(raw) as typeof data) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        if (res.status === 401) {
          setErrorMsg("Sesión expirada. Inicia sesión de nuevo.");
          return;
        }
        const msg = Array.isArray(data.message) ? data.message.join(" ") : data.message;
        throw new Error(msg || raw || "Error al detectar techo");
      }
      const polygon = data?.polygon;
      if (!polygon || !Array.isArray(polygon) || polygon.length < 3) {
        setSuccessMsg("");
        setErrorMsg(
          (typeof data?.message === "string" && data.message) ||
            "No se detectó un contorno. Haz clic en el centro del techo, no en el patio ni la calle.",
        );
        return;
      }
      setPolygonFromRing(polygon);
      setSuccessMsg(
        data?.source === "building"
          ? "Contorno del edificio. Ajusta las esquinas al borde del techo y elige la inclinación."
          : "Contorno por el color del satélite. Revisa las esquinas antes de guardar.",
      );
      setTimeout(() => setSuccessMsg(""), 5000);
    } catch (e) {
      setSuccessMsg("");
      setErrorMsg((e as Error)?.message ?? "No se pudo detectar el techo.");
    } finally {
      detectingRef.current = false;
      setDetectingRoof(false);
    }
  }

  useEffect(() => {
    detectAtRef.current = detectRoofAt;
    dropPinRef.current = dropPin;
  });

  function detectRoofAuto() {
    if (!mapReady) return;
    if (placingPin || !detectionPin) {
      placeDetectionPin();
      return;
    }
    void detectRoofAt(detectionPin.lng, detectionPin.lat);
  }

  async function downloadReportPdf() {
    const address = selectedPlace || query.trim();
    if (!address) {
      setErrorMsg("Primero busca y selecciona una dirección.");
      return;
    }
    if (!measure || !roofingSummary) {
      setErrorMsg("Primero dibuja el polígono del techo.");
      return;
    }
    setDownloadingPdf(true);
    setErrorMsg("");
    try {
      const poly = polygonRef.current;
      const ring = poly ? polygonCoords(poly) : undefined;
      const polygon = ring && ring.length ? [...ring, ring[0]] : undefined;
      const token = typeof window !== "undefined" ? localStorage.getItem("br_admin_token") : null;
      const res = await fetch(`${API_BASE_URL}/roof-report/pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          address,
          measure,
          roofingSummary: {
            footprintFt2: roofingSummary.footprintFt2,
            pitchKey: roofingSummary.pitchKey,
            pitchMultiplier: roofingSummary.pitchMultiplier,
            actualRoofAreaFt2: roofingSummary.actualRoofAreaFt2,
            squares: roofingSummary.squares,
            wastePercent: roofingSummary.wastePercent,
            squaresWithWaste: roofingSummary.squaresWithWaste,
            perimeterFt: roofingSummary.perimeterFt,
            materials: roofingSummary.materials,
            edges: roofingSummary.edges,
          },
          polygon,
        }),
      });
      if (!res.ok) {
        if (res.status === 401) {
          setErrorMsg("Sesión expirada. Inicia sesión de nuevo.");
          return;
        }
        throw new Error((await res.text()) || "Error al generar el informe");
      }
      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition");
      const filename = disp?.match(/filename="?([^"]+)"?/)?.[1] ?? "boys-roofing-report.pdf";
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setSuccessMsg("Informe PDF descargado.");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (e) {
      setErrorMsg((e as Error)?.message ?? "No se pudo descargar el informe PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function saveMeasurement() {
    if (!selectedPlace && !query.trim()) {
      setErrorMsg("Primero busca y selecciona una dirección.");
      return;
    }
    if (!measure) {
      setErrorMsg("Primero dibuja el polígono del techo.");
      return;
    }
    try {
      setSaving(true);
      setErrorMsg("");
      const poly = polygonRef.current;
      let polygonGeoJSON: { type: "Polygon"; coordinates: [number, number][][] } | null = null;
      if (poly) {
        const coords = polygonCoords(poly);
        if (coords.length) coords.push(coords[0]);
        polygonGeoJSON = { type: "Polygon", coordinates: [coords] };
      }
      const payload = {
        address: selectedPlace || query.trim(),
        measure,
        roofingSummary: roofingSummary ?? undefined,
        polygon: polygonGeoJSON ? { type: "Feature", geometry: polygonGeoJSON } : undefined,
        savedAt: new Date().toISOString(),
      };
      const key = "br_saved_measurements";
      const prev = sessionStorage.getItem(key);
      const list = prev ? (JSON.parse(prev) as object[]) : [];
      list.unshift(payload);
      sessionStorage.setItem(key, JSON.stringify(list.slice(0, 30)));
      setSuccessMsg("Medición guardada correctamente.");
      setTimeout(() => setSuccessMsg(""), 4000);
    } catch {
      setErrorMsg("No se pudo guardar la medición.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!mapElRef.current || !apiKey) {
      if (!apiKey) setErrorMsg("Falta NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.");
      return;
    }

    setOptions({ key: apiKey, v: "weekly" });
    let cancelled = false;
    const listeners: google.maps.MapsEventListener[] = [];

    const mapError = (err: unknown) => {
      const raw = String((err as Error)?.message ?? err ?? "");
      if (/RefererNotAllowed|referer/i.test(raw)) {
        return "Google no admite esta URL en la clave. En Clave de API 1, sitios web, pon https://www.boysroofing.company/* con el asterisco.";
      }
      if (/ApiNotActivated|not been used|Maps JavaScript/i.test(raw)) {
        return "Falta habilitar Maps JavaScript API en el proyecto Boys roofing (Biblioteca → Maps JavaScript API → Habilitar).";
      }
      if (/BillingNotEnabled|billing/i.test(raw)) {
        return "La facturación del proyecto no está vinculada. En Google Cloud abre Facturación y confirma la cuenta.";
      }
      if (/InvalidKey|DeletedApiProject/i.test(raw)) {
        return "La clave de Vercel no coincide con Clave de API 1, o el proyecto está mal. Copia de nuevo Mostrar clave y haz Redeploy.";
      }
      return raw ? `No se pudo cargar el mapa: ${raw}` : "No se pudo cargar el mapa de Google.";
    };

    (async () => {
      try {
        const { Map } = await importLibrary("maps");
        await importLibrary("geometry");
        if (cancelled || !mapElRef.current) return;

        const map = new Map(mapElRef.current, {
          center: { lat: 30.0802, lng: -94.1266 },
          zoom: 19,
          mapTypeId: "hybrid",
          mapTypeControl: true,
          streetViewControl: false,
          fullscreenControl: true,
          zoomControl: true,
          tilt: 0,
          clickableIcons: false,
        });
        mapRef.current = map;

        const addSketchPoint = (latLng: google.maps.LatLng) => {
          sketchPointsRef.current.push(latLng);
          if (!sketchLineRef.current) {
            sketchLineRef.current = new google.maps.Polyline({
              map,
              path: sketchPointsRef.current,
              strokeColor: "#E5383B",
              strokeWeight: 2,
            });
          } else {
            sketchLineRef.current.setPath(sketchPointsRef.current);
          }
        };

        listeners.push(
          map.addListener("click", (e: google.maps.MapMouseEvent) => {
            if (!e.latLng) return;
            if (placingPinRef.current) {
              dropPinRef.current(e.latLng.lng(), e.latLng.lat());
              return;
            }
            if (!drawingRef.current) return;
            addSketchPoint(e.latLng);
          }),
        );
        listeners.push(
          map.addListener("dblclick", (e: google.maps.MapMouseEvent) => {
            if (!drawingRef.current) return;
            e.stop();
            finishSketch();
          }),
        );

        try {
          const last = sessionStorage.getItem("br_last_place");
          if (last) {
            const parsed = JSON.parse(last) as { place_name?: string; center?: [number, number] };
            if (parsed.place_name) {
              setSelectedPlace(parsed.place_name);
              setQuery(parsed.place_name);
            }
            if (parsed.center) {
              map.setCenter({ lng: parsed.center[0], lat: parsed.center[1] });
              map.setZoom(20);
            }
          }
        } catch {}

        setMapReady(true);
      } catch (err) {
        console.error("Error loading Google Maps:", err);
        setErrorMsg(mapError(err));
      }
    })();

    return () => {
      cancelled = true;
      listeners.forEach((l) => l.remove());
      clearSketch();
      polygonRef.current?.setMap(null);
      pinOverlayRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [apiKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    pinOverlayRef.current?.remove();
    pinOverlayRef.current = null;
    if (!detectionPin) return;
    const center = { lat: detectionPin.lat, lng: detectionPin.lng };
    const halo = new google.maps.Circle({
      map,
      center,
      radius: 7,
      fillColor: "#E01018",
      fillOpacity: 0.18,
      strokeColor: "#E01018",
      strokeWeight: 1,
      clickable: false,
      zIndex: 40,
    });
    const dot = new google.maps.Circle({
      map,
      center,
      radius: 2.4,
      fillColor: "#E01018",
      fillOpacity: 1,
      strokeColor: "#ffffff",
      strokeWeight: 2,
      clickable: false,
      zIndex: 41,
    });
    pinOverlayRef.current = {
      remove: () => {
        halo.setMap(null);
        dot.setMap(null);
      },
    };
    return () => {
      pinOverlayRef.current?.remove();
      pinOverlayRef.current = null;
    };
  }, [mapReady, detectionPin?.lng, detectionPin?.lat]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    lineOverlaysRef.current.forEach((p) => p.setMap(null));
    lineOverlaysRef.current = [];
    const overlays: google.maps.Polyline[] = [];
    for (const line of roofLines) {
      const poly = new google.maps.Polyline({
        map,
        path: line.path,
        strokeColor: edgeMeta(line.kind).color,
        strokeWeight: line.source === "outline" ? 4 : 5,
        strokeOpacity: 0.95,
        clickable: true,
        zIndex: line.source === "outline" ? 3 : 4,
      });
      poly.addListener("click", (e: google.maps.PolyMouseEvent) => {
        if (placingPinRef.current && e.latLng) {
          dropPinRef.current(e.latLng.lng(), e.latLng.lat());
          return;
        }
        if (drawingRef.current) return;
        if (line.source === "interior") {
          setRoofLines((prev) => prev.filter((l) => l.id !== line.id));
          return;
        }
        setRoofLines((prev) =>
          prev.map((l) => (l.id === line.id ? { ...l, kind: cycleOutlineKind(l.kind) } : l)),
        );
      });
      overlays.push(poly);
    }
    lineOverlaysRef.current = overlays;
    return () => {
      overlays.forEach((p) => p.setMap(null));
    };
  }, [mapReady, roofLines]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <p className="text-xs text-br-white/60">
            {lineTool
              ? `Traza el ${edgeMeta(lineTool).es.toLowerCase()} sobre el techo. Doble clic para cerrar.`
              : drawing
                ? "Haz clic en cada esquina del techo. Doble clic para cerrar el polígono."
                : "Dibuja el contorno. El borde se marca como alero o faldón. Traza la cumbrera y los valles encima."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-full border border-br-smoke-light bg-br-smoke/40 px-4 py-2 text-xs font-medium text-br-pearl hover:bg-br-smoke-light/60 transition"
              onClick={goToMyLocation}
              disabled={!mapReady}
            >
              <MapPinIcon className="h-4 w-4" />
              Mi ubicación
            </button>
            <button
              type="button"
              disabled={!mapReady}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition ${
                placingPin
                  ? "border-amber-300 bg-amber-400/40 text-amber-50"
                  : "border-amber-500/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
              }`}
              onClick={placeDetectionPin}
            >
              <MapPinIcon className="h-4 w-4" />
              {placingPin ? "Clic en el techo…" : "Colocar pin"}
            </button>
            {detectionPin && (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-br-smoke-light bg-br-smoke/40 px-4 py-2 text-xs font-medium text-br-pearl hover:bg-br-smoke-light/60 transition"
                onClick={removeDetectionPin}
              >
                Quitar pin
              </button>
            )}
            <button
              type="button"
              disabled={!mapReady}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition ${
                drawing
                  ? "border-amber-400 bg-amber-400/30 text-amber-100"
                  : "border-br-smoke-light bg-br-smoke/40 text-br-pearl hover:bg-br-smoke-light/60"
              }`}
              onClick={drawing ? finishSketch : startDrawing}
            >
              <PencilSquareIcon className="h-4 w-4" />
              {drawing ? (lineTool ? "Cerrar línea" : "Cerrar polígono") : "Dibujar polígono"}
            </button>
            {(["ridge", "valley", "hip"] as EdgeKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                disabled={!mapReady || !measure}
                onClick={() => (lineTool === kind ? finishSketch() : startLineTool(kind))}
                className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
                style={{
                  borderColor: `${edgeMeta(kind).color}99`,
                  background: lineTool === kind ? `${edgeMeta(kind).color}33` : "transparent",
                  color: edgeMeta(kind).color,
                }}
              >
                {edgeMeta(kind).es}
              </button>
            ))}
            <button
              type="button"
              disabled={!mapReady || detectingRoof}
              className="inline-flex items-center gap-2 rounded-full border border-br-red-main/50 bg-br-red-main/10 px-4 py-2 text-xs font-medium text-br-red-light hover:bg-br-red-main/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
              onClick={detectRoofAuto}
            >
              <SparklesIcon className="h-4 w-4" />
              {detectingRoof ? "Detectando…" : "Detectar techo"}
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-full border border-br-smoke-light bg-br-smoke/40 px-4 py-2 text-xs font-medium text-br-pearl hover:bg-br-smoke-light/60 transition"
              onClick={clearPolygon}
            >
              <TrashIcon className="h-4 w-4" />
              Limpiar
            </button>
            <button
              type="button"
              disabled={!measure || !roofingSummary}
              className="inline-flex items-center gap-2 rounded-full border border-br-smoke-light bg-br-smoke/40 px-4 py-2 text-xs font-medium text-br-pearl hover:bg-br-smoke-light/60 disabled:opacity-50 disabled:cursor-not-allowed transition"
              onClick={copySummaryToClipboard}
            >
              <ClipboardDocumentIcon className="h-4 w-4" />
              Copiar resumen
            </button>
            <button
              type="button"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-br-red-main px-5 py-2 text-xs font-semibold text-white hover:bg-br-red-light disabled:opacity-60 disabled:cursor-not-allowed transition"
              onClick={saveMeasurement}
            >
              <DocumentArrowDownIcon className="h-4 w-4" />
              {saving ? "Guardando..." : "Guardar"}
            </button>
            <button
              type="button"
              disabled={!measure || !roofingSummary || downloadingPdf}
              className="inline-flex items-center gap-2 rounded-full border border-br-red-main/60 bg-br-red-main/10 px-5 py-2 text-xs font-semibold text-br-red-light hover:bg-br-red-main/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
              onClick={downloadReportPdf}
            >
              <DocumentTextIcon className="h-4 w-4" />
              {downloadingPdf ? "Generando PDF…" : "Informe PDF"}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 md:flex-row">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                searchExact();
              }
            }}
            placeholder='Ej: "123 Main St, Beaumont, TX 77701"'
            className="w-full rounded-lg bg-br-carbon border border-br-smoke-light px-3 py-2 text-sm text-br-pearl placeholder:text-br-white/40"
          />
          <button
            type="button"
            onClick={searchExact}
            disabled={searching || !query.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-br-red-main px-4 py-2 text-sm font-semibold text-white hover:bg-br-red-light disabled:opacity-60 disabled:cursor-not-allowed transition"
          >
            <MagnifyingGlassIcon className="h-4 w-4" />
            {searching ? "Buscando..." : "Buscar"}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-br-white/90" role="alert">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-br-white/90 inline-flex items-center gap-2"
            role="status"
          >
            <CheckCircleIcon className="h-5 w-5 text-emerald-400 shrink-0" />
            {successMsg}
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-2">
          <div className="h-[560px] w-full rounded-2xl border border-br-smoke-light overflow-hidden bg-br-smoke/20">
            <div ref={mapElRef} className="w-full h-full" />
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-br-white/60 px-1">
            {EDGE_KINDS.map((k) => (
              <span key={k.id} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-sm" style={{ background: k.color }} />
                {k.es}
              </span>
            ))}
            <span>Clic en un borde para cambiar alero / faldón / limatesa. Clic en una línea interior para borrarla.</span>
          </div>
        </div>

        <aside className="rounded-2xl border border-br-smoke-light bg-br-carbon/60 p-4 shadow-inner overflow-y-auto max-h-[560px]">
          <h3 className="text-sm font-semibold text-br-pearl border-b border-br-smoke-light pb-2">
            Medición y materiales
          </h3>
          <div className="mt-3 text-xs text-br-white/60">
            <p className="text-br-white/50 mb-1">Dirección</p>
            <p className="text-br-pearl font-medium break-words">
              {selectedPlace || (query.trim() ? query.trim() : "—")}
            </p>
          </div>

          {!measure ? (
            <div className="mt-4 rounded-lg border border-dashed border-br-smoke-light/60 bg-br-smoke/20 p-4 text-center">
              <p className="text-xs text-br-white/50">
                Pulsa Detectar techo y haz clic en el centro del techo. El polígono se corrige arrastrando las esquinas.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-br-white/50 mb-1.5">Pendiente (pitch)</p>
                <select
                  value={pitchKey}
                  onChange={(e) => setPitchKey(e.target.value)}
                  className="w-full rounded-lg bg-br-smoke border border-br-smoke-light px-2 py-1.5 text-xs text-br-pearl focus:ring-1 focus:ring-br-red-main"
                >
                  {PITCH_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-br-white/50 mb-1.5">Desperdicio (material)</p>
                <select
                  value={wastePercent}
                  onChange={(e) => setWastePercent(Number(e.target.value))}
                  className="w-full rounded-lg bg-br-smoke border border-br-smoke-light px-2 py-1.5 text-xs text-br-pearl focus:ring-1 focus:ring-br-red-main"
                >
                  {WASTE_OPTIONS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-lg border border-br-smoke-light bg-br-smoke/30 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-br-white/50 mb-2">Líneas del techo</p>
                <ul className="space-y-1.5 text-xs text-br-pearl">
                  {EDGE_KINDS.map((k) => (
                    <li key={k.id} className="flex justify-between">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: k.color }} />
                        {k.es}
                      </span>
                      <span className="font-semibold">{fmt(sumByKind(roofLines)[k.id], 0)} ft</span>
                    </li>
                  ))}
                </ul>
              </div>

              {roofingSummary && (
                <>
                  <div className="rounded-lg bg-br-red-main/15 border border-br-red-main/30 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-br-white/50">Squares (a ordenar)</p>
                    <p className="text-2xl font-bold text-br-red-main">{fmt(roofingSummary.squaresWithWaste, 2)}</p>
                    <p className="text-[10px] text-br-white/50 mt-0.5">
                      {fmt(roofingSummary.squares, 2)} sin desperdicio
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded bg-br-smoke/40 px-2 py-1.5">
                      <span className="text-br-white/50">Planta (ft²)</span>
                      <span className="block font-semibold text-br-pearl">{fmt(measure.areaFt2, 0)}</span>
                    </div>
                    <div className="rounded bg-br-smoke/40 px-2 py-1.5">
                      <span className="text-br-white/50">Techo real (ft²)</span>
                      <span className="block font-semibold text-br-pearl">
                        {fmt(roofingSummary.actualRoofAreaFt2, 0)}
                      </span>
                    </div>
                    <div className="rounded bg-br-smoke/40 px-2 py-1.5 col-span-2">
                      <span className="text-br-white/50">Perímetro (drip edge)</span>
                      <span className="block font-semibold text-br-pearl">{fmt(measure.perimeterFt, 0)} ft lineal</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-br-smoke-light bg-br-smoke/30 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-br-white/50 mb-2 flex items-center gap-1">
                      <CubeIcon className="h-3.5 w-3.5" /> Materiales sugeridos
                    </p>
                    <ul className="space-y-1.5 text-xs text-br-pearl">
                      <li className="flex justify-between">
                        <span>Bundles (tejas)</span>
                        <span className="font-semibold">{roofingSummary.materials.bundlesShingles}</span>
                      </li>
                      <li className="flex justify-between">
                        <span>Rollos underlayment</span>
                        <span className="font-semibold">{roofingSummary.materials.underlaymentRolls}</span>
                      </li>
                      <li className="flex justify-between">
                        <span>Clavos (lbs)</span>
                        <span className="font-semibold">{roofingSummary.materials.nailsLbs}</span>
                      </li>
                      <li className="flex justify-between">
                        <span>Ridge cap (ft)</span>
                        <span className="font-semibold">{roofingSummary.materials.ridgeCapLinearFt}</span>
                      </li>
                      <li className="flex justify-between">
                        <span>Drip edge (ft)</span>
                        <span className="font-semibold">{roofingSummary.materials.dripEdgeLinearFt}</span>
                      </li>
                      <li className="flex justify-between">
                        <span>Valley metal (ft)</span>
                        <span className="font-semibold">{roofingSummary.materials.valleyLinearFt}</span>
                      </li>
                    </ul>
                  </div>
                  <p className="text-[11px] text-br-white/45">* Planta desde satélite. Verificar en sitio.</p>
                </>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
