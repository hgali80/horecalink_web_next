import { canonicalCatalogKey } from "./catalogKeys.js";

export const CATALOG_GROUP_ORDER = ["equipment", "display-service", "stainless-steel", "institutional"];

export function getCatalogGroupRank(key) {
  const rank = CATALOG_GROUP_ORDER.indexOf(canonicalCatalogKey("group", key));
  return rank === -1 ? CATALOG_GROUP_ORDER.length : rank;
}

export function compareCatalogGroups(a, b) {
  return getCatalogGroupRank(a.key) - getCatalogGroupRank(b.key);
}
