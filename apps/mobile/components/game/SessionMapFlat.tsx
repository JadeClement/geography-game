import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { getCountryIdsForRegion } from "@worldly/core/regions";
import geojson from "../../assets/geo/countries.geo.json";
import { Colors } from "../../constants/theme";
import { haptics } from "../../lib/haptics";

type BBox = { minLon: number; minLat: number; maxLon: number; maxLat: number };

const SMALL_COUNTRY_MARKERS = new Set([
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

const WORLD: BBox = { minLon: -170, minLat: -55, maxLon: 190, maxLat: 75 };

function featureId(feature: any): string | null {
  const id =
    feature?.properties?.["ISO3166-1-Alpha-3"] ||
    feature?.properties?.iso_a3 ||
    feature?.properties?.id;
  if (!id || id === "-99") return null;
  return String(id);
}

function geometryBBox(geometry: any): BBox | null {
  if (!geometry) return null;
  const bbox: BBox = {
    minLon: Infinity,
    minLat: Infinity,
    maxLon: -Infinity,
    maxLat: -Infinity,
  };
  const polys =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  for (const poly of polys) {
    for (const ring of poly) {
      for (const [lon, lat] of ring) {
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
        bbox.minLon = Math.min(bbox.minLon, lon);
        bbox.minLat = Math.min(bbox.minLat, lat);
        bbox.maxLon = Math.max(bbox.maxLon, lon);
        bbox.maxLat = Math.max(bbox.maxLat, lat);
      }
    }
  }
  if (!Number.isFinite(bbox.minLon)) return null;
  return bbox;
}

function geometryAnchor(geometry: any): [number, number] | null {
  const box = geometryBBox(geometry);
  if (!box) return null;
  return [(box.minLon + box.maxLon) / 2, (box.minLat + box.maxLat) / 2];
}

function regionViewBBox(
  regionId: string | undefined,
  featureById: Map<string, any>
): BBox {
  if (!regionId || regionId === "world") return WORLD;

  const ids = getCountryIdsForRegion(regionId);
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  for (const id of ids) {
    const feature = featureById.get(id);
    const anchor = feature ? geometryAnchor(feature.geometry) : null;
    if (!anchor) continue;
    const [lon, lat] = anchor;
    minLon = Math.min(minLon, lon);
    minLat = Math.min(minLat, lat);
    maxLon = Math.max(maxLon, lon);
    maxLat = Math.max(maxLat, lat);
  }

  if (!Number.isFinite(minLon)) return WORLD;

  const lngSpan = Math.max(maxLon - minLon, 8);
  const latSpan = Math.max(maxLat - minLat, 8);
  return {
    minLon: minLon - lngSpan * 0.15,
    minLat: Math.max(-85, minLat - latSpan * 0.15),
    maxLon: maxLon + lngSpan * 0.15,
    maxLat: Math.min(85, maxLat + latSpan * 0.15),
  };
}

function boxesOverlap(a: BBox, b: BBox) {
  return !(
    a.maxLon < b.minLon ||
    a.minLon > b.maxLon ||
    a.maxLat < b.minLat ||
    a.minLat > b.maxLat
  );
}

function projectInBBox(
  lon: number,
  lat: number,
  bbox: BBox,
  w: number,
  h: number
) {
  const x = ((lon - bbox.minLon) / (bbox.maxLon - bbox.minLon)) * w;
  const y = ((bbox.maxLat - lat) / (bbox.maxLat - bbox.minLat)) * h;
  return [x, y];
}

function ringToPath(ring: number[][], bbox: BBox, w: number, h: number) {
  return (
    ring
      .map((coord, i) => {
        const [x, y] = projectInBBox(coord[0], coord[1], bbox, w, h);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ") + " Z"
  );
}

function featureToPath(feature: any, bbox: BBox, w: number, h: number) {
  const g = feature.geometry;
  if (!g) return "";
  const polys =
    g.type === "Polygon"
      ? [g.coordinates]
      : g.type === "MultiPolygon"
        ? g.coordinates
        : [];
  return polys
    .map((poly: number[][][]) =>
      poly.map((ring) => ringToPath(ring, bbox, w, h)).join(" ")
    )
    .join(" ");
}

type Props = {
  region?: string;
  promptIds?: string[];
  highlightId?: string | null;
  wrongId?: string | null;
  interactive?: boolean;
  onSelect?: (countryId: string) => void;
};

let cachedFeatureById: Map<string, any> | null = null;

function getFeatureById() {
  if (!cachedFeatureById) {
    cachedFeatureById = new Map();
    for (const feature of (geojson as any).features || []) {
      const id = featureId(feature);
      if (id) cachedFeatureById.set(id, feature);
    }
  }
  return cachedFeatureById;
}

/** Flat SVG session map — fills its parent. */
export function SessionMapFlat({
  region,
  promptIds = [],
  highlightId,
  wrongId,
  interactive = true,
  onSelect,
}: Props) {
  const width = 360;
  const height = 400;

  const promptSet = useMemo(
    () => new Set(promptIds.filter(Boolean)),
    [promptIds]
  );

  const { features, viewBBox, markers } = useMemo(() => {
    const featureById = getFeatureById();
    const all = ((geojson as any).features || []) as any[];
    const viewBBox = regionViewBBox(region, featureById);

    const features = all.filter((f) => {
      const box = geometryBBox(f.geometry);
      return box ? boxesOverlap(box, viewBBox) : false;
    });

    const markerIds = new Set<string>([
      ...promptSet,
      ...(highlightId ? [highlightId] : []),
      ...(wrongId ? [wrongId] : []),
    ]);

    const markers: { id: string; x: number; y: number; fill: string }[] = [];
    for (const id of markerIds) {
      if (!SMALL_COUNTRY_MARKERS.has(id)) continue;
      const feature = featureById.get(id);
      const anchor = feature ? geometryAnchor(feature.geometry) : null;
      if (!anchor) continue;
      const [x, y] = projectInBBox(anchor[0], anchor[1], viewBBox, width, height);
      let fill = Colors.brand.amber;
      if (id === highlightId) fill = Colors.status.correct;
      if (id === wrongId) fill = Colors.status.incorrect;
      markers.push({ id, x, y, fill });
    }

    return { features, viewBBox, markers };
  }, [region, promptSet, highlightId, wrongId]);

  return (
    <View style={styles.wrap}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        <Rect
          x={0}
          y={0}
          width={width}
          height={height}
          fill={Colors.background.secondary}
        />
        {features.map((f: any, i: number) => {
          const id = featureId(f);
          if (!id) return null;
          const d = featureToPath(f, viewBBox, width, height);
          if (!d) return null;

          let fill = "#2a4060";
          if (promptSet.has(id) && !highlightId && !wrongId) {
            fill = Colors.brand.amber;
          }
          if (id === highlightId) fill = Colors.status.correct;
          if (id === wrongId) fill = Colors.status.incorrect;

          return (
            <Path
              key={`${id}-${i}`}
              d={d}
              fill={fill}
              stroke={Colors.border.medium}
              strokeWidth={0.5}
              onPress={
                interactive && onSelect
                  ? () => {
                      haptics.tap();
                      onSelect(id);
                    }
                  : undefined
              }
            />
          );
        })}
        {markers.map((m) => (
          <Circle
            key={`marker-${m.id}`}
            cx={m.x}
            cy={m.y}
            r={6}
            fill={m.fill}
            stroke="#F0F6FF"
            strokeWidth={1.5}
            onPress={
              interactive && onSelect
                ? () => {
                    haptics.tap();
                    onSelect(m.id);
                  }
                : undefined
            }
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: Colors.background.secondary,
  },
});
