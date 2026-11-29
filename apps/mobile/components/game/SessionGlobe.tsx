"use dom";

import { useEffect, useRef, useState } from "react";

const PROMPT_COLOR = "#EF9F27";
const CORRECT_COLOR = "#3DD6A3";
const WRONG_COLOR = "#E24B4A";
const LAND_COLOR = "#2a4060";
const OCEAN_COLOR = "#0F2133";
const MAPBOX_JS = "https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.js";
const MAPBOX_CSS = "https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.css";

const REGION_CAMERA: Record<
  string,
  { center: [number, number]; zoom: number }
> = {
  world: { center: [10, 20], zoom: 1.15 },
  africa: { center: [18, 3], zoom: 2.35 },
  asia: { center: [95, 28], zoom: 2.15 },
  europe: { center: [15, 54], zoom: 2.9 },
  northAmerica: { center: [-95, 40], zoom: 2.25 },
  southAmerica: { center: [-60, -18], zoom: 2.4 },
  oceania: { center: [155, -18], zoom: 2.35 },
};

const SMALL_MARKERS = new Set([
  "MUS",
  "SYC",
  "COM",
  "MDV",
  "STP",
  "CPV",
  "MHL",
  "PLW",
  "BRB",
  "GRD",
  "VCT",
  "KNA",
  "LCA",
  "ATG",
  "DMA",
  "BHS",
  "TTO",
  "SLB",
  "FJI",
  "VUT",
  "WSM",
  "TON",
  "FSM",
  "NRU",
  "TUV",
  "COK",
  "NIU",
  "KIR",
  "TLS",
  "SGP",
  "BHR",
  "QAT",
  "MLT",
  "AND",
  "LIE",
  "MCO",
  "SMR",
  "VAT",
  "LUX",
]);

const SMALL_CENTROIDS: Record<string, [number, number]> = {
  MUS: [57.55, -20.3],
  SYC: [55.45, -4.68],
  COM: [43.33, -11.65],
  MDV: [73.5, 3.2],
  STP: [6.6, 0.2],
  CPV: [-23.6, 15.1],
  MHL: [171.2, 7.1],
  PLW: [134.6, 7.5],
  BRB: [-59.55, 13.17],
  GRD: [-61.68, 12.11],
  VCT: [-61.2, 13.25],
  KNA: [-62.75, 17.35],
  LCA: [-60.98, 13.9],
  ATG: [-61.8, 17.05],
  DMA: [-61.37, 15.4],
  BHS: [-77.4, 25.0],
  TTO: [-61.25, 10.6],
  SLB: [160.0, -9.5],
  FJI: [178.0, -18.0],
  VUT: [167.0, -16.0],
  WSM: [-172.1, -13.8],
  TON: [-175.2, -21.2],
  FSM: [158.2, 6.9],
  NRU: [166.93, -0.52],
  TUV: [179.2, -8.5],
  COK: [-159.8, -21.2],
  NIU: [-169.87, -19.05],
  KIR: [173.0, 1.4],
  TLS: [125.7, -8.8],
  SGP: [103.8, 1.35],
  BHR: [50.55, 26.0],
  QAT: [51.2, 25.3],
  MLT: [14.4, 35.9],
  AND: [1.52, 42.5],
  LIE: [9.55, 47.15],
  MCO: [7.42, 43.73],
  SMR: [12.45, 43.93],
  VAT: [12.45, 41.9],
  LUX: [6.13, 49.8],
};

const WORLDVIEW_FILTER: any[] = [
  "all",
  ["==", ["get", "disputed"], "false"],
  [
    "any",
    ["==", "all", ["get", "worldview"]],
    ["in", "US", ["get", "worldview"]],
  ],
];

type Props = {
  token: string;
  region?: string;
  promptIds?: string[];
  highlightId?: string | null;
  wrongId?: string | null;
  interactive?: boolean;
  onSelect?: (countryId: string) => Promise<void> | void;
  onFailed?: () => Promise<void> | void;
  onReady?: () => Promise<void> | void;
  dom?: import("expo/dom").DOMProps;
};

function paintColor(
  promptIds: string[],
  highlightId: string | null | undefined,
  wrongId: string | null | undefined
): any {
  const expr: any[] = ["case"];
  if (highlightId) {
    expr.push(["==", ["get", "iso_3166_1_alpha_3"], highlightId], CORRECT_COLOR);
  }
  if (wrongId) {
    expr.push(["==", ["get", "iso_3166_1_alpha_3"], wrongId], WRONG_COLOR);
  }
  if (!highlightId && !wrongId) {
    for (const id of promptIds) {
      if (!id) continue;
      expr.push(["==", ["get", "iso_3166_1_alpha_3"], id], PROMPT_COLOR);
    }
  }
  expr.push(LAND_COLOR);
  return expr;
}

function loadMapbox(): Promise<any> {
  const w = window as any;
  if (w.mapboxgl) return Promise.resolve(w.mapboxgl);

  if (!document.querySelector(`link[href="${MAPBOX_CSS}"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = MAPBOX_CSS;
    document.head.appendChild(link);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(
      `script[src="${MAPBOX_JS}"]`
    ) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve((window as any).mapboxgl));
      existing.addEventListener("error", () => reject(new Error("mapbox script")));
      return;
    }
    const script = document.createElement("script");
    script.src = MAPBOX_JS;
    script.async = true;
    script.onload = () => resolve((window as any).mapboxgl);
    script.onerror = () => reject(new Error("mapbox script"));
    document.head.appendChild(script);
  });
}

export default function SessionGlobe({
  token,
  region,
  promptIds = [],
  highlightId,
  wrongId,
  interactive = true,
  onSelect,
  onFailed,
  onReady,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const propsRef = useRef({
    promptIds,
    highlightId,
    wrongId,
    interactive,
    onSelect,
    region,
  });
  propsRef.current = {
    promptIds,
    highlightId,
    wrongId,
    interactive,
    onSelect,
    region,
  };

  useEffect(() => {
    let cancelled = false;
    let map: any = null;

    (async () => {
      try {
        if (!containerRef.current || !token) throw new Error("no token");
        const mapboxgl = await loadMapbox();
        if (cancelled) return;

        mapboxgl.accessToken = token;
        map = new mapboxgl.Map({
          container: containerRef.current,
          style: "mapbox://styles/mapbox/dark-v11",
          projection: "globe",
          center: REGION_CAMERA.world.center,
          zoom: REGION_CAMERA.world.zoom,
          pitch: 0,
          maxPitch: 0,
          attributionControl: false,
        });
        mapRef.current = map;

        const transform = map.transform;
        if (transform && "_horizonShift" in transform) {
          transform._horizonShift = 0;
        }

        map.on("style.load", () => {
          if (cancelled) return;
          map.setFog({
            color: "rgb(11, 26, 44)",
            "high-color": "rgb(15, 33, 51)",
            "horizon-blend": 0.02,
            "space-color": "rgb(5, 10, 20)",
            "star-intensity": 0.35,
          });

          map.addSource("country-boundaries", {
            type: "vector",
            url: "mapbox://mapbox.country-boundaries-v1",
          });

          map.addLayer({
            id: "country-fill",
            type: "fill",
            source: "country-boundaries",
            "source-layer": "country_boundaries",
            filter: WORLDVIEW_FILTER,
            paint: {
              "fill-color": paintColor(
                propsRef.current.promptIds,
                propsRef.current.highlightId,
                propsRef.current.wrongId
              ),
              "fill-opacity": 0.92,
            },
          });

          map.addLayer({
            id: "country-outline",
            type: "line",
            source: "country-boundaries",
            "source-layer": "country_boundaries",
            filter: WORLDVIEW_FILTER,
            paint: {
              "line-color": "rgba(255,255,255,0.18)",
              "line-width": 0.6,
            },
          });

          map.addSource("small-markers", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });

          map.addLayer({
            id: "small-marker-halo",
            type: "circle",
            source: "small-markers",
            paint: {
              "circle-radius": 8,
              "circle-color": "#F0F6FF",
              "circle-opacity": 0.9,
            },
          });

          map.addLayer({
            id: "small-marker-fill",
            type: "circle",
            source: "small-markers",
            paint: {
              "circle-radius": 5.5,
              "circle-color": ["get", "color"],
            },
          });

          const cam =
            REGION_CAMERA[propsRef.current.region || "world"] ||
            REGION_CAMERA.world;
          map.jumpTo({ center: cam.center, zoom: cam.zoom, pitch: 0, bearing: 0 });

          // markers
          const ids = new Set<string>([
            ...propsRef.current.promptIds,
            ...(propsRef.current.highlightId
              ? [propsRef.current.highlightId]
              : []),
            ...(propsRef.current.wrongId ? [propsRef.current.wrongId] : []),
          ]);
          const features: any[] = [];
          for (const id of ids) {
            if (!SMALL_MARKERS.has(id)) continue;
            const center = SMALL_CENTROIDS[id];
            if (!center) continue;
            let color = PROMPT_COLOR;
            if (id === propsRef.current.highlightId) color = CORRECT_COLOR;
            else if (id === propsRef.current.wrongId) color = WRONG_COLOR;
            features.push({
              type: "Feature",
              properties: { id, color },
              geometry: { type: "Point", coordinates: center },
            });
          }
          map.getSource("small-markers").setData({
            type: "FeatureCollection",
            features,
          });

          setStatus("ready");
          void onReady?.();
        });

        map.on("error", () => {
          setStatus("error");
          void onFailed?.();
        });

        map.on("click", (event: any) => {
          if (!propsRef.current.interactive || !propsRef.current.onSelect) return;
          const layers = ["country-fill", "small-marker-fill"].filter((id) =>
            map.getLayer(id)
          );
          if (!layers.length) return;
          const features = map.queryRenderedFeatures(event.point, { layers });
          if (!features.length) return;
          const f = features[0];
          const id = f.properties?.iso_3166_1_alpha_3 || f.properties?.id;
          if (id) void propsRef.current.onSelect?.(String(id));
        });
      } catch {
        if (!cancelled) {
          setStatus("error");
          void onFailed?.();
        }
      }
    })();

    return () => {
      cancelled = true;
      if (map) map.remove();
      mapRef.current = null;
    };
  }, [token, onFailed]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer?.("country-fill")) return;
    map.setPaintProperty(
      "country-fill",
      "fill-color",
      paintColor(promptIds, highlightId, wrongId)
    );

    if (!map.getSource?.("small-markers")) return;
    const ids = new Set<string>([
      ...promptIds,
      ...(highlightId ? [highlightId] : []),
      ...(wrongId ? [wrongId] : []),
    ]);
    const features: any[] = [];
    for (const id of ids) {
      if (!SMALL_MARKERS.has(id)) continue;
      const center = SMALL_CENTROIDS[id];
      if (!center) continue;
      let color = PROMPT_COLOR;
      if (id === highlightId) color = CORRECT_COLOR;
      else if (id === wrongId) color = WRONG_COLOR;
      features.push({
        type: "Feature",
        properties: { id, color },
        geometry: { type: "Point", coordinates: center },
      });
    }
    map.getSource("small-markers").setData({
      type: "FeatureCollection",
      features,
    });
  }, [promptIds, highlightId, wrongId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const cam = REGION_CAMERA[region || "world"] || REGION_CAMERA.world;
    map.jumpTo({ center: cam.center, zoom: cam.zoom, pitch: 0, bearing: 0 });
  }, [region]);

  return (
    <div
      style={{
        width: "100%",
        height: 280,
        borderRadius: 12,
        overflow: "hidden",
        background: OCEAN_COLOR,
        position: "relative",
      }}
    >
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%" }}
      />
      {status === "loading" ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#8AA4BE",
            fontSize: 13,
            pointerEvents: "none",
          }}
        >
          Loading map…
        </div>
      ) : null}
    </div>
  );
}
