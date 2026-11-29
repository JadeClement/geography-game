import { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Mapbox, {
  Atmosphere,
  Camera,
  CircleLayer,
  FillLayer,
  LineLayer,
  MapView,
  ShapeSource,
  StyleURL,
  VectorSource,
} from "@rnmapbox/maps";
import { Colors } from "../../constants/theme";
import { haptics } from "../../lib/haptics";

const PROMPT = "#EF9F27";
const CORRECT = "#3DD6A3";
const WRONG = "#E24B4A";
const LAND = "#2a4060";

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
  region?: string;
  promptIds?: string[];
  highlightId?: string | null;
  wrongId?: string | null;
  interactive?: boolean;
  onSelect?: (countryId: string) => void;
};

function fillColorExpr(
  promptIds: string[],
  highlightId?: string | null,
  wrongId?: string | null
): any {
  const expr: any[] = ["case"];
  if (highlightId) {
    expr.push(["==", ["get", "iso_3166_1_alpha_3"], highlightId], CORRECT);
  }
  if (wrongId) {
    expr.push(["==", ["get", "iso_3166_1_alpha_3"], wrongId], WRONG);
  }
  if (!highlightId && !wrongId) {
    for (const id of promptIds) {
      if (!id) continue;
      expr.push(["==", ["get", "iso_3166_1_alpha_3"], id], PROMPT);
    }
  }
  expr.push(LAND);
  return expr;
}

let tokenConfigured = false;

function ensureToken() {
  if (tokenConfigured) return true;
  const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
  if (!token) return false;
  Mapbox.setAccessToken(token);
  tokenConfigured = true;
  return true;
}

/**
 * Native Mapbox globe — spin + pinch-zoom. Requires a rebuild that includes
 * `@rnmapbox/maps`.
 */
export function SessionMapNative({
  region,
  promptIds = [],
  highlightId,
  wrongId,
  interactive = true,
  onSelect,
}: Props) {
  const cameraRef = useRef<any>(null);
  const hasToken = ensureToken();

  const cam = REGION_CAMERA[region || "world"] || REGION_CAMERA.world;

  const fillColor = useMemo(
    () => fillColorExpr(promptIds, highlightId, wrongId),
    [promptIds, highlightId, wrongId]
  );

  const markers = useMemo(() => {
    const ids = new Set<string>([
      ...promptIds.filter(Boolean),
      ...(highlightId ? [highlightId] : []),
      ...(wrongId ? [wrongId] : []),
    ]);
    const features: GeoJSON.Feature[] = [];
    for (const id of ids) {
      if (!SMALL_MARKERS.has(id)) continue;
      const center = SMALL_CENTROIDS[id];
      if (!center) continue;
      let color = PROMPT;
      if (id === highlightId) color = CORRECT;
      else if (id === wrongId) color = WRONG;
      features.push({
        type: "Feature",
        properties: { id, color },
        geometry: { type: "Point", coordinates: center },
      });
    }
    return { type: "FeatureCollection" as const, features };
  }, [promptIds, highlightId, wrongId]);

  useEffect(() => {
    cameraRef.current?.setCamera({
      centerCoordinate: cam.center,
      zoomLevel: cam.zoom,
      pitch: 0,
      heading: 0,
      animationDuration: 0,
    });
  }, [cam.center, cam.zoom]);

  if (!hasToken) return null;

  return (
    <View style={styles.wrap}>
      <MapView
        style={styles.map}
        styleURL={StyleURL.Dark}
        projection="globe"
        logoEnabled={false}
        attributionEnabled={false}
        compassEnabled={false}
        scaleBarEnabled={false}
        pitchEnabled={false}
        rotateEnabled
        scrollEnabled
        zoomEnabled
        onPress={(feature) => {
          if (!interactive || !onSelect) return;
          // Prefer properties from vector hit; MapView onPress may be empty ocean.
          const props = feature?.properties as Record<string, unknown> | undefined;
          const id =
            (props?.iso_3166_1_alpha_3 as string) ||
            (props?.id as string) ||
            null;
          if (id) {
            haptics.tap();
            onSelect(String(id));
          }
        }}
      >
        <Camera
          ref={cameraRef}
          defaultSettings={{
            centerCoordinate: cam.center,
            zoomLevel: cam.zoom,
            pitch: 0,
          }}
          maxPitch={0}
        />

        <Atmosphere
          style={{
            color: "rgb(11, 26, 44)",
            highColor: "rgb(15, 33, 51)",
            horizonBlend: 0.02,
            spaceColor: "rgb(5, 10, 20)",
            starIntensity: 0.35,
          }}
        />

        <VectorSource
          id="country-boundaries"
          url="mapbox://mapbox.country-boundaries-v1"
          onPress={(e) => {
            if (!interactive || !onSelect) return;
            const f = e.features?.[0];
            const id =
              f?.properties?.iso_3166_1_alpha_3 || f?.properties?.id || null;
            if (id) {
              haptics.tap();
              onSelect(String(id));
            }
          }}
        >
          <FillLayer
            id="country-fill"
            sourceLayerID="country_boundaries"
            filter={WORLDVIEW_FILTER}
            style={{
              fillColor,
              fillOpacity: 0.92,
            }}
          />
          <LineLayer
            id="country-outline"
            sourceLayerID="country_boundaries"
            filter={WORLDVIEW_FILTER}
            style={{
              lineColor: "rgba(255,255,255,0.18)",
              lineWidth: 0.6,
            }}
          />
        </VectorSource>

        <ShapeSource
          id="small-markers"
          shape={markers}
          onPress={(e) => {
            if (!interactive || !onSelect) return;
            const id = e.features?.[0]?.properties?.id;
            if (id) {
              haptics.tap();
              onSelect(String(id));
            }
          }}
        >
          <CircleLayer
            id="small-marker-halo"
            style={{
              circleRadius: 8,
              circleColor: "#F0F6FF",
              circleOpacity: 0.9,
            }}
          />
          <CircleLayer
            id="small-marker-fill"
            style={{
              circleRadius: 5.5,
              circleColor: ["get", "color"],
            }}
          />
        </ShapeSource>
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: Colors.background.secondary,
  },
  map: { flex: 1 },
});
