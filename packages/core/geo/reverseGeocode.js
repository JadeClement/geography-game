/**
 * Resolve an arbitrary (lng, lat) — e.g. a geotagged photo — to a country
 * ISO3 entirely on-device, against the same country-polygon GeoJSON already
 * bundled for the map (no network geocoding).
 *
 * `pointInGeometry`/`distanceToGeometry` (distance.js) always test a point
 * against one already-known country's geometry (scoring a map-click guess),
 * where the click is expected to already be near that specific country. That
 * function unwraps each ring vertex relative to the *query point's* own
 * longitude, which is safe when the query is near the ring but breaks down
 * here: reverse-geocoding tests every country, including ones on the far
 * side of the world, and a large country (Russia's mainland spans ~30–180°E)
 * can get torn in half wherever the query's antipodal meridian happens to
 * cross it, producing false "inside" hits (verified: an Anchorage, AK point
 * falsely matched Russia through exactly this mechanism).
 *
 * This module instead unwraps each polygon *once*, relative to its own first
 * vertex, at index-build time — a country's own shape never spans more than
 * ~180° from a sensible local anchor, so this is always safe — then unwraps
 * the (single) query point into that same per-polygon frame before testing.
 * Bounding boxes are likewise computed per-polygon in the unwrapped frame, so
 * a dateline-crossing sub-polygon (Chukotka, Fiji, the Aleutians) gets a tight
 * box instead of one spanning the whole globe.
 */

import { haversineKm } from "./distance.js";

const NEAR_BORDER_PAD_DEG = 0.1;

function getFeatureId(feature) {
  const props = feature?.properties || {};
  const id = props["ISO3166-1-Alpha-3"] || props.iso_a3 || props.id;
  return id && id !== "-99" ? id : null;
}

function polygonsFromGeometry(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return geometry.coordinates ? [geometry.coordinates] : [];
  if (geometry.type === "MultiPolygon" && Array.isArray(geometry.coordinates)) {
    return geometry.coordinates;
  }
  return [];
}

function unwrapLng(lng, refLng) {
  let result = lng;
  while (result - refLng > 180) result -= 360;
  while (result - refLng < -180) result += 360;
  return result;
}

function firstVertexLng(rings) {
  for (const ring of rings) {
    if (!Array.isArray(ring)) continue;
    for (const point of ring) {
      if (Array.isArray(point) && Number.isFinite(point[0])) return point[0];
    }
  }
  return null;
}

/**
 * Pre-unwraps one polygon (exterior + holes) relative to its own reference
 * longitude and computes its bbox in that same frame.
 * @returns {{ refLng: number, rings: number[][][], bbox: object } | null}
 */
function buildPolygonEntry(rawRings) {
  const refLng = firstVertexLng(rawRings);
  if (refLng == null) return null;

  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const rings = rawRings.map((ring) => {
    if (!Array.isArray(ring)) return [];
    const out = [];
    for (const point of ring) {
      if (!Array.isArray(point) || point.length < 2) continue;
      const lat = point[1];
      const lng = unwrapLng(point[0], refLng);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      out.push([lng, lat]);
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    return out;
  });

  if (!Number.isFinite(minLng)) return null;
  return { refLng, rings, bbox: { minLng, minLat, maxLng, maxLat } };
}

/**
 * @param {object} geojson - FeatureCollection of country Polygon/MultiPolygon
 * @returns {{ id: string, polygons: { refLng, rings, bbox }[] }[]}
 */
export function buildCountryGeoIndex(geojson) {
  const features = geojson?.features || [];
  const index = [];
  for (const feature of features) {
    const id = getFeatureId(feature);
    if (!id || !feature.geometry) continue;
    const polygons = polygonsFromGeometry(feature.geometry)
      .map(buildPolygonEntry)
      .filter(Boolean);
    if (polygons.length === 0) continue;
    index.push({ id, polygons });
  }
  return index;
}

function bboxContains(bbox, x, y, pad) {
  return (
    x >= bbox.minLng - pad &&
    x <= bbox.maxLng + pad &&
    y >= bbox.minLat - pad &&
    y <= bbox.maxLat + pad
  );
}

/** Even-odd ray cast in the polygon's own already-unwrapped XY frame. */
function pointInRingXY(x, y, ring) {
  if (ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonEntry(x, y, polygon) {
  const rings = polygon.rings;
  if (rings.length === 0 || !pointInRingXY(x, y, rings[0])) return false;
  for (let h = 1; h < rings.length; h += 1) {
    if (pointInRingXY(x, y, rings[h])) return false; // inside a hole
  }
  return true;
}

function closestDistanceKmToPolygon(x, lat, polygon) {
  let bestKm = Infinity;
  for (const ring of polygon.rings) {
    for (let i = 0; i < ring.length - 1; i += 1) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      let t = 0;
      if (len2 > 1e-12) {
        t = ((x - ax) * dx + (lat - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
      }
      const cx = ax + t * dx;
      const cy = ay + t * dy;
      const km = haversineKm(x, lat, cx, cy);
      if (km < bestKm) bestKm = km;
    }
  }
  return bestKm;
}

/**
 * @param {number} lng
 * @param {number} lat
 * @param {{ id, polygons }[]} index - from buildCountryGeoIndex
 * @param {{ maxNearBorderKm?: number }} [opts] - fallback distance for points
 *   just offshore / outside every polygon (GPS jitter near a coastline or
 *   border). 0 disables the fallback (strict inside-only match).
 * @returns {string | null} ISO3, or null if no country resolves.
 */
export function resolvePointToCountry(lng, lat, index, { maxNearBorderKm = 2 } = {}) {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;

  let bestNearId = null;
  let bestNearKm = Infinity;

  for (const entry of index) {
    for (const polygon of entry.polygons) {
      const x = unwrapLng(lng, polygon.refLng);
      if (!bboxContains(polygon.bbox, x, lat, NEAR_BORDER_PAD_DEG)) continue;

      if (pointInPolygonEntry(x, lat, polygon)) return entry.id;

      if (maxNearBorderKm > 0) {
        const km = closestDistanceKmToPolygon(x, lat, polygon);
        if (km < bestNearKm) {
          bestNearKm = km;
          bestNearId = entry.id;
        }
      }
    }
  }

  return maxNearBorderKm > 0 && bestNearKm <= maxNearBorderKm ? bestNearId : null;
}
