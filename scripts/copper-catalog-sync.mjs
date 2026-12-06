import {
  COPPER_CATEGORY, COPPER_SERVING, COPPER_TEA_BOILERS, COPPER_TEA_SKUS, TEA_CATEGORY,
} from "../app/data/copperCatalog.js";
import { canonicalCatalogKey } from "../app/lib/catalog/catalogKeys.js";

export function normalizeCopperCatalogRow(row) {
  if (canonicalCatalogKey("group", row.groupKey) !== "equipment") return row;
  const categoryKey = canonicalCatalogKey("main", row.categoryKey);
  const subcategoryKey = canonicalCatalogKey("sub", row.subcategoryKey);
  if (categoryKey === TEA_CATEGORY && subcategoryKey === "tea-machines" &&
      COPPER_TEA_SKUS.includes(String(row.sku || "").trim())) {
    return {
      ...row,
      categoryKey: COPPER_CATEGORY, category: "bakir-urunler",
      subcategoryKey: COPPER_TEA_BOILERS, subcategory: "bakir-cay-kazanlari",
    };
  }
  if (categoryKey === COPPER_CATEGORY && [COPPER_SERVING, COPPER_TEA_BOILERS].includes(subcategoryKey)) {
    return {
      ...row,
      categoryKey, category: "bakir-urunler",
      subcategoryKey,
      subcategory: subcategoryKey === COPPER_SERVING ? "bakir-sunum-urunleri" : "bakir-cay-kazanlari",
    };
  }
  return row;
}
