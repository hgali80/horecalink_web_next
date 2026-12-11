import { institutionalCategorySkus } from "../../data/institutionalCategorySkus.js";
import { canonicalCatalogKey } from "./catalogKeys.js";

import { packagingFamilies } from "../production.js";

export const plasticPackagingCategory = "plastic-packaging-and-garbage-bags";
const packagingFamilyKeys = new Set(packagingFamilies.map(({ slug }) => slug));

export function plasticPackagingHref(family = "", query = new URLSearchParams()) {
  if (packagingFamilyKeys.has(family)) query.set("family", family);
  const href = "/catalog/institutional/" + plasticPackagingCategory;
  return query.size ? href + "?" + query : href;
}

export function getPlasticPackagingFamily(product) {
  const subcategory = canonicalCatalogKey("sub", product.subcategoryKey);
  if (packagingFamilyKeys.has(subcategory)) return subcategory;
  if (product.categoryKey === "garbage-bags" || subcategory === "garbage-bags-and-liners" ||
      categoryBySku.get(String(product.sku ?? "").trim()) === plasticPackagingCategory) {
    return "garbage-bags";
  }
  return "";
}

function publicCategory(key) {
  return key === "garbage-bags" ? plasticPackagingCategory : key;
}

export const institutionalCategories = Object.fromEntries(
  Object.keys(institutionalCategorySkus).map((key) => [publicCategory(key), []])
);

const categoryBySku = new Map(
  Object.entries(institutionalCategorySkus).flatMap(([key, skus]) =>
    skus.map((sku) => [sku, publicCategory(key)])
  )
);

export function getInstitutionalCategory(category, subcategory) {
  const main = canonicalCatalogKey("main", category);
  const sub = canonicalCatalogKey("sub", subcategory);
  if (main === "garbage-bags" || sub === "garbage-bags-and-liners" ||
      (main === plasticPackagingCategory && packagingFamilyKeys.has(sub))) return plasticPackagingCategory;
  if (main === "portion-products" || sub === "aluminum-containers") return "disposable-products";
  if (main === "storage-and-transport") return "packaging-products";
  return Object.hasOwn(institutionalCategories, main) ? main : "";
}

export function getInstitutionalProductCategory(product) {
  if (getPlasticPackagingFamily(product)) return plasticPackagingCategory;
  return categoryBySku.get(String(product.sku ?? "").trim()) ||
    getInstitutionalCategory(product.categoryKey, product.subcategoryKey);
}

export function filterInstitutionalCatalogProducts(products, category) {
  if (!category) return products;
  return products.filter((product) => getInstitutionalProductCategory(product) === category);
}
