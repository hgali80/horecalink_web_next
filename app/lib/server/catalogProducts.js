import {selectDisplay} from "../catalog/display.js";
import { filterEquipmentCatalogProducts } from "../catalog/equipmentCatalog.js";
import { filterInstitutionalCatalogProducts } from "../catalog/institutionalCatalog.js";
import { canonicalCatalogKey } from "../catalog/catalogKeys.js";
import "server-only";

import { unstable_cache } from "next/cache";
import { getFirestore } from "firebase-admin/firestore";

import { normalizeProduct } from "../firestore/products";
import { getCatalogProductFilters } from "../catalog/catalogProductFilters";
import { compareProductsByCategoryOrder } from "../catalog/productSort";
import { getAdminApp } from "./firebaseAdmin";
import { PUBLIC_PRODUCTS_CACHE_TAG } from "./cacheTags";

const getCachedCatalogProducts = unstable_cache(
  async (filters) => {
    const products = getFirestore(getAdminApp()).collection("products");
    const snapshots = await Promise.all(filters.map(async (constraints) => {
      let query = products.where("active", "==", true).where("webPublished", "==", true);
      for (const constraint of constraints) query = query.where(...constraint);
      return query.get();
    }));

    return snapshots.flatMap((snapshot) => snapshot.docs)
      .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      .map(normalizeProduct)
      .sort(compareProductsByCategoryOrder);
  },
  ["public-catalog-listing-admin-v2"],
  { revalidate: 300, tags: [PUBLIC_PRODUCTS_CACHE_TAG] }
);

export async function getServerCatalogProducts({
  groupKey,
  categoryKey = null,
  subcategoryKey = null,
}) {
  const equipment = canonicalCatalogKey("group", groupKey) === "equipment";
  const products = await getCachedCatalogProducts(getCatalogProductFilters(equipment ? { groupKey } : { groupKey, categoryKey, subcategoryKey }));
  const group=canonicalCatalogKey('group',groupKey);
  if(group==='display-service' || group==='stainless-steel') return selectDisplay(products,group,categoryKey,subcategoryKey);
  if (equipment) return filterEquipmentCatalogProducts(selectDisplay(products,group), categoryKey);
  return canonicalCatalogKey("group", groupKey) === "institutional"
    ? filterInstitutionalCatalogProducts(products, canonicalCatalogKey("main", categoryKey))
    : products;
}
