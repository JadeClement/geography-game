import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import geojson from "../../assets/geo/countries.geo.json";
import countriesManifest from "../../assets/data/countries.json";
import { Colors } from "../../constants/theme";
import { groupStatsByCountry, isLocatedOrBetter } from "../../lib/visited/masteryOverlap";
import type { VisitedEntry } from "../../store/visitedStore";

function project(lon: number, lat: number, w: number, h: number) {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return [x, y];
}

function ringToPath(ring: number[][], w: number, h: number) {
  return (
    ring
      .map((coord, i) => {
        const [x, y] = project(coord[0], coord[1], w, h);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ") + " Z"
  );
}

function featureToPath(feature: any, w: number, h: number) {
  const g = feature.geometry;
  if (!g) return "";
  const polys =
    g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return polys
    .map((poly: number[][][]) => poly.map((ring: number[][]) => ringToPath(ring, w, h)).join(" "))
    .join(" ");
}

const NOT_VISITED = "#1a2a3a";
const VISITED_ONLY = Colors.brand.amber;
const VISITED_AND_LEARNED = Colors.brand.teal;

const neighborCountById = new Map<string, number>(
  ((countriesManifest as any).countries || []).map((c: any) => [
    c.iso3,
    Array.isArray(c.neighbors) ? c.neighbors.length : 0,
  ])
);

export function VisitedMapSVG({
  visited,
  mastery,
}: {
  visited: Record<string, VisitedEntry>;
  mastery: any;
}) {
  const width = 360;
  const height = 180;

  const statsByCountry = useMemo(() => groupStatsByCountry(mastery), [mastery]);
  const features = (geojson as any).features || [];

  return (
    <View style={styles.wrap}>
      <Svg width="100%" height={200} viewBox={`0 0 ${width} ${height}`}>
        {features.map((f: any, i: number) => {
          const id =
            f.properties?.["ISO3166-1-Alpha-3"] || f.properties?.iso_a3 || f.properties?.id;
          const d = featureToPath(f, width, height);
          if (!d) return null;

          const isVisited = id ? Boolean(visited[id]) : false;
          const isLearned = id
            ? isLocatedOrBetter(statsByCountry.get(id), neighborCountById.get(id))
            : false;
          const overlap = isVisited && isLearned;

          return (
            <Path
              key={i}
              d={d}
              fill={!isVisited ? NOT_VISITED : overlap ? VISITED_AND_LEARNED : VISITED_ONLY}
              stroke={overlap ? Colors.text.primary : Colors.border.subtle}
              strokeWidth={overlap ? 0.8 : 0.3}
            />
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 200 },
});
