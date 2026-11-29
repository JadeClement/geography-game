import {
  getMasteryTier,
  masteryTierRank,
  MASTERY_TIERS,
} from "@worldly/core/learn/masteryTiers";

/**
 * Flattens the `/api/mastery/all` response (bucketed by mode) into
 * per-country stat rows, the shape `getMasteryTier` expects. Read-only
 * consumer of mastery — this is the ONLY point of contact between the
 * visited-countries feature and mastery data, purely for map display; it
 * never writes anything back into country_stats or the EMA pipeline.
 */
export function groupStatsByCountry(mastery: any): Map<string, any[]> {
  const map = new Map<string, any[]>();
  const add = (rows: any[] | undefined, modeKey: string) => {
    for (const row of rows || []) {
      if (!row?.countryId) continue;
      if (!map.has(row.countryId)) map.set(row.countryId, []);
      map.get(row.countryId)!.push({ ...row, mode: row.mode ?? modeKey });
    }
  };
  add(mastery?.countries, "countries");
  add(mastery?.capitals, "capitals");
  add(mastery?.flags, "flags");
  add(mastery?.neighbors, "neighbors");
  return map;
}

/** True once a country has reached the Located tier or better (Located or Worldly). */
export function isLocatedOrBetter(stats: any[] | undefined, neighborCount?: number): boolean {
  const tier = getMasteryTier({ stats: stats ?? [], neighborCount });
  return masteryTierRank(tier) >= masteryTierRank(MASTERY_TIERS.LOCATED);
}
