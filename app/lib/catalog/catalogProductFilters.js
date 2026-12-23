import { canonicalCatalogKey } from "./catalogKeys.js";
import {
  COPPER_CATEGORY,
  COPPER_SERVING,
  COPPER_TEA_BOILERS,
  COPPER_TEA_SKUS,
  LEGACY_COPPER_SERVING,
  TEA_CATEGORY,
} from "../../data/copperCatalog.js";

export function getCatalogProductFilters({ groupKey, categoryKey, subcategoryKey }) {
  const group = canonicalCatalogKey("group", groupKey);
  const category = canonicalCatalogKey("main", categoryKey);
  const subcategory = canonicalCatalogKey("sub", subcategoryKey);
  if(group==='display-service') return [
    [['groupKey','==',group]],
    [['categoryKey','==','display-and-service-equipment'],['groupKey','==','equipment']],
    [['categoryKey','==','serving-lines'],['groupKey','==','stainless-steel']]
  ];
  const groupFilter = ["groupKey", "==", group];
  const primary = [groupFilter];
  const teaSkus = [...COPPER_TEA_SKUS, ...COPPER_TEA_SKUS.map(Number)];
  if (group === "institutional") return [primary];
  if (category) primary.push(["categoryKey", "==", category]);
  if (subcategory === COPPER_SERVING && group === "equipment") {
    primary.push(["subcategoryKey", "in", [COPPER_SERVING, ...LEGACY_COPPER_SERVING]]);
  } else if (subcategory) {
    primary.push(["subcategoryKey", "==", subcategory]);
  }

  if (group !== "equipment") return [primary];
  if (category === COPPER_CATEGORY && (!subcategory || subcategory === COPPER_TEA_BOILERS)) {
    return [primary, [
      groupFilter,
      ["categoryKey", "==", TEA_CATEGORY],
      ["subcategoryKey", "==", "tea-machines"],
      ["sku", "in", teaSkus],
    ]];
  }
  if (category === TEA_CATEGORY && (!subcategory || subcategory === "tea-machines")) {
    return [primary, [
      groupFilter,
      ["categoryKey", "==", COPPER_CATEGORY],
      ["subcategoryKey", "==", COPPER_TEA_BOILERS],
      ["sku", "in", teaSkus],
    ]];
  }
  return [primary];
}
