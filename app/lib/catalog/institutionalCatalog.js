import { institutionalCategorySkus } from "../../data/institutionalCategorySkus.js";
import { canonicalCatalogKey } from "./catalogKeys.js";

export const institutionalCategories = Object.fromEntries(
  Object.keys(institutionalCategorySkus).map((key) => [key, []])
);

const categoryBySku = new Map(
  Object.entries(institutionalCategorySkus).flatMap(([key, skus]) =>
    skus.map((sku) => [sku, key])
  )
);

export function getInstitutionalCategory(category, subcategory) {
  const main = canonicalCatalogKey("main", category);
  const sub = canonicalCatalogKey("sub", subcategory);
  if (sub === "garbage-bags-and-liners") return "garbage-bags";
  if (main === "portion-products" || sub === "aluminum-containers") return "disposable-products";
  if (main === "storage-and-transport") return "packaging-products";
  return Object.hasOwn(institutionalCategories, main) ? main : "";
}

export function getInstitutionalProductCategory(product) {
  return categoryBySku.get(String(product.sku ?? "").trim()) ||
    getInstitutionalCategory(product.categoryKey, product.subcategoryKey);
}

export function filterInstitutionalCatalogProducts(products, category) {
  if (!category) return products;
  return products.filter((product) => getInstitutionalProductCategory(product) === category);
}
