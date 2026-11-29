import { api } from "../api";
import type { CountryVisitResult } from "./scan";
import { useVisitedStore, type VisitedEntry } from "../../store/visitedStore";

const SYNC_CONCURRENCY = 5;

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Push scan/manual results to the server. Only ISO3 + date + counts ever leave the device. */
export async function syncVisitedResults(
  results: CountryVisitResult[],
  source: "photo" | "manual" = "photo"
): Promise<{ synced: string[]; failed: string[] }> {
  const outcomes = await mapWithConcurrency(results, SYNC_CONCURRENCY, async (result) => {
    try {
      await api.recordVisitedCountry({
        countryId: result.countryId,
        source,
        firstSeen: result.firstSeen,
        evidenceCount: result.evidenceCount,
        confirmed: result.confirmed,
      });
      return { countryId: result.countryId, ok: true };
    } catch {
      return { countryId: result.countryId, ok: false };
    }
  });

  return {
    synced: outcomes.filter((o) => o.ok).map((o) => o.countryId),
    failed: outcomes.filter((o) => !o.ok).map((o) => o.countryId),
  };
}

/** Refetch the canonical (confirmed/unconfirmed) split from the server into the store. */
export async function refreshVisitedFromServer(): Promise<void> {
  const { visited } = await api.getVisitedCountries();
  const confirmed: VisitedEntry[] = [];
  const pending: VisitedEntry[] = [];
  for (const row of visited || []) {
    const entry: VisitedEntry = {
      countryId: row.countryId,
      source: row.source,
      firstSeen: row.firstSeen,
      evidenceCount: row.evidenceCount,
      confirmed: row.confirmed,
    };
    (row.confirmed ? confirmed : pending).push(entry);
  }
  useVisitedStore.getState().setVisited(confirmed);
  useVisitedStore.getState().setPendingReview(pending);
}

/** Full pipeline for a completed scan: sync both lists, then reload canonical state. */
export async function syncScanResults(
  results: CountryVisitResult[]
): Promise<{ synced: string[]; failed: string[] }> {
  const outcome = await syncVisitedResults(results, "photo");
  await refreshVisitedFromServer().catch(() => {
    // Offline / API error — the store keeps whatever it already had; the
    // next successful refresh (app open, settings re-scan) will reconcile.
  });
  useVisitedStore.getState().setLastScanAt(Date.now());
  return outcome;
}

/** Manual "add a country I've visited" — works with zero photo permission. */
export async function addManualVisitedCountry(countryId: string): Promise<void> {
  await api.recordVisitedCountry({
    countryId,
    source: "manual",
    firstSeen: null,
    evidenceCount: 1,
    confirmed: true,
  });
  await refreshVisitedFromServer().catch(() => {});
}

export async function dismissPendingCountry(countryId: string): Promise<void> {
  useVisitedStore.getState().removePendingReview(countryId);
  await api.dismissVisitedCountry(countryId).catch(() => {});
}

export async function confirmPendingCountry(countryId: string): Promise<void> {
  const entry = useVisitedStore
    .getState()
    .pendingReview.find((e) => e.countryId === countryId);
  if (!entry) return;
  await api.recordVisitedCountry({
    countryId,
    source: entry.source,
    firstSeen: entry.firstSeen,
    evidenceCount: entry.evidenceCount,
    confirmed: true,
  });
  await refreshVisitedFromServer().catch(() => {});
}

export async function clearAllVisitedData(): Promise<void> {
  await api.clearVisitedCountries();
  useVisitedStore.getState().clearAll();
}
