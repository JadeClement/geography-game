import { AssetField, MediaType, Query, type Asset } from "expo-media-library";
import {
  buildCountryGeoIndex,
  resolvePointToCountry,
} from "@worldly/core/geo/reverseGeocode";
import geojson from "../../assets/geo/countries.geo.json";

// ~11km at the equator — coarse enough that a single trip's photos collapse
// into one cluster, fine enough to tell apart two cities in the same country.
const GRID_DEG = 0.1;
const PAGE_SIZE = 200;
const LOCATION_CONCURRENCY = 12;

let geoIndex: ReturnType<typeof buildCountryGeoIndex> | null = null;
function getGeoIndex() {
  if (!geoIndex) geoIndex = buildCountryGeoIndex(geojson as any);
  return geoIndex;
}

function gridKey(lat: number, lng: number): string {
  const gLat = Math.round(lat / GRID_DEG) * GRID_DEG;
  const gLng = Math.round(lng / GRID_DEG) * GRID_DEG;
  return `${gLat.toFixed(1)}_${gLng.toFixed(1)}`;
}

export type ScanProgress = { photosProcessed: number };

export type CountryVisitResult = {
  countryId: string;
  evidenceCount: number;
  daySpan: number;
  firstSeen: string; // YYYY-MM-DD
  confirmed: boolean;
};

export type ScanResult = {
  confirmed: CountryVisitResult[];
  pendingReview: CountryVisitResult[];
  photosScanned: number;
};

async function withConcurrency<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const item = items[cursor++];
      await fn(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/**
 * Enumerates geotagged photos, clusters/dedupes their coordinates to a
 * coarse grid (Step 3.3) so a single trip resolves once, resolves each
 * cluster to a country on-device (Step 3.4), then aggregates per country
 * (Step 3.5) and applies the confirmation rule (Step 3.6). Raw coordinates
 * and asset references are only ever held in memory for the duration of
 * this call — nothing is written to disk or synced (Step 3.8).
 *
 * @param sinceMs - only consider photos created after this time, for a
 *   "re-run scan for photos added since last scan" (Step 3, Step 4 settings entry).
 * @param onProgress - fired as batches complete; no total is reported since
 *   the on-device API has no cheap up-front count (see Assumptions).
 */
export async function scanPhotoLibraryForVisitedCountries(
  sinceMs?: number,
  onProgress?: (progress: ScanProgress) => void
): Promise<ScanResult> {
  const clusters = new Map<string, { lat: number; lng: number; days: Set<string> }>();
  let offset = 0;
  let photosScanned = 0;
  let done = false;

  while (!done) {
    let q = new Query().eq(AssetField.MEDIA_TYPE, MediaType.IMAGE);
    if (sinceMs) q = q.gte(AssetField.CREATION_TIME, sinceMs);
    const page: Asset[] = await q
      .orderBy(AssetField.CREATION_TIME)
      .offset(offset)
      .limit(PAGE_SIZE)
      .exe();

    if (page.length === 0) break;

    await withConcurrency(page, LOCATION_CONCURRENCY, async (asset) => {
      let location: { latitude: number; longitude: number } | null = null;
      let creationTime: number | null = null;
      try {
        [location, creationTime] = await Promise.all([
          asset.getLocation(),
          asset.getCreationTime(),
        ]);
      } catch {
        return; // Asset vanished mid-scan, or location unreadable — skip it.
      }
      if (
        !location ||
        !Number.isFinite(location.latitude) ||
        !Number.isFinite(location.longitude)
      ) {
        return;
      }
      const key = gridKey(location.latitude, location.longitude);
      const day = new Date(creationTime ?? Date.now()).toISOString().slice(0, 10);
      let cluster = clusters.get(key);
      if (!cluster) {
        cluster = { lat: location.latitude, lng: location.longitude, days: new Set() };
        clusters.set(key, cluster);
      }
      cluster.days.add(day);
    });

    photosScanned += page.length;
    onProgress?.({ photosProcessed: photosScanned });
    offset += page.length;
    if (page.length < PAGE_SIZE) done = true;
  }

  const index = getGeoIndex();
  const byCountry = new Map<string, { clusterCount: number; days: Set<string> }>();

  for (const cluster of clusters.values()) {
    const countryId = resolvePointToCountry(cluster.lng, cluster.lat, index);
    if (!countryId) continue;
    let entry = byCountry.get(countryId);
    if (!entry) {
      entry = { clusterCount: 0, days: new Set() };
      byCountry.set(countryId, entry);
    }
    entry.clusterCount += 1;
    for (const day of cluster.days) entry.days.add(day);
  }

  const confirmed: CountryVisitResult[] = [];
  const pendingReview: CountryVisitResult[] = [];

  for (const [countryId, entry] of byCountry) {
    const days = Array.from(entry.days).sort();
    const isConfirmed = entry.clusterCount >= 2 || days.length >= 2;
    const result: CountryVisitResult = {
      countryId,
      evidenceCount: entry.clusterCount,
      daySpan: days.length,
      firstSeen: days[0],
      confirmed: isConfirmed,
    };
    (isConfirmed ? confirmed : pendingReview).push(result);
  }

  return { confirmed, pendingReview, photosScanned };
}
